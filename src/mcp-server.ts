import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { loadConfig, validateConfig } from "./config/index.ts";
import * as FixtureResolver from "./modules/fixture-resolver/index.ts";
import * as MarketChecker from "./modules/stake-checker/index.ts";
import * as OddsIngestor from "./modules/odds-ingestor/index.ts";
import * as AlternativeFinder from "./modules/alternative-finder/index.ts";
import { analyzeMarket } from "./domain/math/index.ts";
import { analyzeWithLLM } from "./adapters/llm/deepseek.ts";

// ── Bootstrap ────────────────────────────────────────────
const config = loadConfig();
const configErrors = validateConfig(config);
if (configErrors.length > 0) {
  console.error("Config errors:");
  configErrors.forEach((e) => console.error(`  ✗ ${e}`));
  process.exit(1);
}

const server = new Server(
  {
    name: "bet-analyzer",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

// ── Tool Definitions ────────────────────────────────────
server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "resolve_fixture",
      description: "Resolve a natural language fixture query to a structured fixture. Returns the best match and any alternatives.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Natural language fixture query (e.g. 'England vs Argentina', 'Lakers Celtics')" },
        },
        required: ["query"],
      },
    },
    {
      name: "check_stake_availability",
      description: "Check whether a resolved fixture has active markets on the primary odds provider (SportsGameOdds).",
      inputSchema: {
        type: "object",
        properties: {
          fixtureId: { type: "string", description: "Fixture ID from resolve_fixture" },
        },
        required: ["fixtureId"],
      },
    },
    {
      name: "get_odds",
      description: "Fetch and normalize odds from the primary provider (SportsGameOdds) for a fixture.",
      inputSchema: {
        type: "object",
        properties: {
          fixtureId: { type: "string", description: "Fixture ID from resolve_fixture" },
        },
        required: ["fixtureId"],
      },
    },
    {
      name: "analyze_fixture",
      description: "Full bet analysis for a fixture: math engine (implied prob, EV, Kelly) + LLM reasoning verdict. Returns structured analysis with value assessment.",
      inputSchema: {
        type: "object",
        properties: {
          fixtureId: { type: "string", description: "Fixture ID from resolve_fixture" },
        },
        required: ["fixtureId"],
      },
    },
    {
      name: "find_alternatives",
      description: "Find alternative fixtures from the primary odds provider when the requested fixture is unavailable or poor value.",
      inputSchema: {
        type: "object",
        properties: {
          sport: { type: "string", description: "Sport to search (e.g. 'soccer', 'basketball')", default: "soccer" },
          fixtureId: { type: "string", description: "Optional fixture ID to exclude from results" },
        },
        required: [],
      },
    },
  ],
}));

// ── Tool Handlers ────────────────────────────────────────
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "resolve_fixture": {
        const query = String(args?.query || "");
        if (!query) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "query is required" }) }], isError: true };
        }
        const result = await FixtureResolver.resolveFixture(query, config);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "check_stake_availability": {
        const fixtureId = String(args?.fixtureId || "");
        if (!fixtureId) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "fixtureId is required" }) }], isError: true };
        }
        const result = await MarketChecker.checkAvailability(fixtureId, config);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "get_odds": {
        const fixtureId = String(args?.fixtureId || "");
        if (!fixtureId) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "fixtureId is required" }) }], isError: true };
        }
        const result = await OddsIngestor.ingestOdds(fixtureId, config);
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }

      case "analyze_fixture": {
        const fixtureId = String(args?.fixtureId || "");
        if (!fixtureId) {
          return { content: [{ type: "text", text: JSON.stringify({ error: "fixtureId is required" }) }], isError: true };
        }

        const availability = await MarketChecker.checkAvailability(fixtureId, config);
        if (availability.status === "unavailable") {
          const mockFixture = { id: fixtureId, homeTeam: "", awayTeam: "", kickoff: "", league: "", sport: "", externalIds: { sportsgameodds: fixtureId } };
          const alternatives = await AlternativeFinder.findAlternatives(mockFixture, config);
          return {
            content: [{
              type: "text",
              text: JSON.stringify({
                fixture: mockFixture,
                stakeAvailable: false,
                markets: [],
                verdict: null,
                alternatives,
                analyzedAt: new Date().toISOString(),
              }),
            }],
          };
        }

        const snapshot = await OddsIngestor.ingestOdds(fixtureId, config);
        const markets = snapshot.markets.map((m) => {
          const analysis = analyzeMarket(m.stakeOdds);
          return { ...m, ...analysis };
        });

        // Fetch fixture details for better LLM context
        const fixtureResult = await FixtureResolver.resolveFixture(fixtureId, config);
        const fixtureInfo = fixtureResult.fixture || { id: fixtureId, homeTeam: "Unknown", awayTeam: "Unknown", kickoff: "", league: "", sport: "", externalIds: { sportsgameodds: fixtureId } };

        let verdict;
        const firstMarket = markets[0];
        if (firstMarket) {
          try {
            verdict = await analyzeWithLLM(
              {
                homeTeam: fixtureInfo.homeTeam,
                awayTeam: fixtureInfo.awayTeam,
                league: fixtureInfo.league,
                sport: fixtureInfo.sport,
                kickoff: fixtureInfo.kickoff,
                marketType: firstMarket.type,
                stakeOdds: firstMarket.stakeOdds,
                impliedProbability: firstMarket.impliedProbability,
                fairProbability: firstMarket.fairProbability,
                ev: firstMarket.ev,
              },
              config,
            );
          } catch (err) {
            verdict = {
              estimatedTrueProbability: firstMarket.impliedProbability,
              valueVerdict: "marginal",
              reasoningSummary: "LLM analysis unavailable.",
              confidenceLevel: "low",
              riskFlags: ["LLM unavailable"],
            };
          }
        }

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              fixture: fixtureInfo,
              stakeAvailable: true,
              markets,
              verdict,
              alternatives: [],
              analyzedAt: new Date().toISOString(),
            }),
          }],
        };
      }

      case "find_alternatives": {
        const sport = String(args?.sport || "soccer");
        const excludeId = String(args?.fixtureId || "");
        const mockFixture = { id: excludeId, homeTeam: "", awayTeam: "", kickoff: "", league: "", sport, externalIds: {} };
        const alternatives = await AlternativeFinder.findAlternatives(mockFixture, config);
        return { content: [{ type: "text", text: JSON.stringify({ sport, alternatives }) }] };
      }

      default:
        return { content: [{ type: "text", text: JSON.stringify({ error: `Unknown tool: ${name}` }) }], isError: true };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { content: [{ type: "text", text: JSON.stringify({ error: message }) }], isError: true };
  }
});

// ── Start ────────────────────────────────────────────────
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[bet-analyzer-mcp] Running on stdio transport");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
