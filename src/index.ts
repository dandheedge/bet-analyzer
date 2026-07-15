import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadConfig, validateConfig } from "./config/index.ts";
import * as FixtureResolver from "./modules/fixture-resolver/index.ts";
import * as StakeChecker from "./modules/stake-checker/index.ts";
import * as OddsIngestor from "./modules/odds-ingestor/index.ts";
import * as AlternativeFinder from "./modules/alternative-finder/index.ts";
import { analyzeMarket } from "./domain/math/index.ts";
import { analyzeWithLLM } from "./adapters/llm/deepseek.ts";
import type { AnalysisResult, LLMAnalysis } from "./domain/entities/index.ts";

// ── Bootstrap ────────────────────────────────────────────
const config = loadConfig();
const configErrors = validateConfig(config);
if (configErrors.length > 0) {
  console.error("Config errors:");
  configErrors.forEach((e) => console.error(`  ✗ ${e}`));
  console.error("\nSet missing values in .env or environment variables.");
  process.exit(1);
}

console.log(`[bet-analyzer] Config OK — ${config.DEEPSEEK_MODEL} / Stake:${config.STAKE_API_KEY.slice(0, 4)}...`);

// ── App ──────────────────────────────────────────────────
const app = new Hono();
app.use("*", cors());

// Health
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    version: "0.1.0",
    timestamp: new Date().toISOString(),
    llmProvider: "deepseek",
    llmModel: config.DEEPSEEK_MODEL,
  });
});

// ── Tool: Resolve Fixture ────────────────────────────────
app.post("/tools/fixture/resolve", async (c) => {
  const body = await c.req.json();
  const query = String(body?.query || "").trim();

  if (!query) {
    return c.json({ error: "query is required" }, 400);
  }

  const { fixture, alternatives } = await FixtureResolver.resolveFixture(query, config);

  if (!fixture) {
    return c.json({
      found: false,
      message: `No fixture found matching "${query}"`,
      alternatives: [],
    });
  }

  return c.json({ found: true, fixture, alternatives });
});

// ── Tool: Stake Availability Check ──────────────────────
app.get("/tools/fixture/:id/stake-check", async (c) => {
  const id = c.req.param("id");
  const availability = await StakeChecker.checkStakeAvailability(id, config);
  return c.json(availability);
});

// ── Tool: Get Odds ──────────────────────────────────────
app.get("/tools/fixture/:id/odds", async (c) => {
  const id = c.req.param("id");
  const snapshot = await OddsIngestor.ingestOdds(id, config);
  return c.json(snapshot);
});

// ── Tool: Full Analysis ──────────────────────────────────
app.get("/tools/fixture/:id/analysis", async (c) => {
  const id = c.req.param("id");

  // 1. Check availability
  const availability = await StakeChecker.checkStakeAvailability(id, config);

  if (availability.status === "unavailable") {
    // Return with alternatives
    const mockFixture = { id, homeTeam: "", awayTeam: "", kickoff: "", league: "", sport: "", externalIds: { stake: id } };
    const alternatives = await AlternativeFinder.findAlternatives(mockFixture, config);
    return c.json({
      fixture: mockFixture,
      stakeAvailable: false,
      markets: [],
      verdict: null,
      alternatives,
      analyzedAt: new Date().toISOString(),
    } satisfies AnalysisResult);
  }

  // 2. Fetch odds
  const snapshot = await OddsIngestor.ingestOdds(id, config);

  // 3. Run math engine
  const markets = snapshot.markets.map((m) => {
    const analysis = analyzeMarket(m.stakeOdds);
    return { ...m, ...analysis };
  });

  // 4. Run LLM analysis on the first available market
  let verdict: LLMAnalysis | undefined;
  const firstMarket = markets[0];
  if (firstMarket) {
    try {
      verdict = await analyzeWithLLM(
        {
          homeTeam: "Unknown",
          awayTeam: "Unknown",
          league: "",
          sport: "",
          kickoff: "",
          marketType: firstMarket.type,
          stakeOdds: firstMarket.stakeOdds,
          impliedProbability: firstMarket.impliedProbability,
          fairProbability: firstMarket.fairProbability,
          ev: firstMarket.ev,
        },
        config,
      );
    } catch (err) {
      console.warn("LLM analysis failed:", err);
      verdict = {
        estimatedTrueProbability: firstMarket.impliedProbability,
        valueVerdict: "marginal",
        reasoningSummary: "LLM analysis unavailable. Rely on quantitative math only.",
        confidenceLevel: "low",
        riskFlags: ["LLM analysis unavailable"],
      };
    }
  }

  // 5. Build response
  const result: AnalysisResult = {
    fixture: { id, homeTeam: "", awayTeam: "", kickoff: "", league: "", sport: "", externalIds: { stake: id } },
    stakeAvailable: availability.status === "available" || availability.status === "partial",
    markets,
    verdict,
    alternatives: [],
    analyzedAt: new Date().toISOString(),
  };

  return c.json(result);
});

// ── Tool: Alternatives ──────────────────────────────────
app.get("/tools/alternatives", async (c) => {
  const sport = c.req.query("sport") || "soccer";
  const mockFixture = { id: "", homeTeam: "", awayTeam: "", kickoff: "", league: "", sport, externalIds: {} };
  const alternatives = await AlternativeFinder.findAlternatives(mockFixture, config);
  return c.json({ sport, alternatives });
});

// ── Tool: Summary ───────────────────────────────────────
app.get("/tools/fixture/:id/summary", async (c) => {
  const id = c.req.param("id");

  const availability = await StakeChecker.checkStakeAvailability(id, config);
  const snapshot = await OddsIngestor.ingestOdds(id, config);

  const topMarkets = snapshot.markets.slice(0, 3).map((m) => {
    const analysis = analyzeMarket(m.stakeOdds);
    return {
      type: m.type,
      line: m.line,
      odds: m.stakeOdds,
      ev: analysis.ev,
      verdict: analysis.recommendedStakeBand,
    };
  });

  return c.json({
    fixtureId: id,
    stakeAvailable: availability.status !== "unavailable",
    topMarkets,
    summary: topMarkets.length > 0
      ? `${topMarkets.length} market(s) available. Best EV: ${topMarkets.map((m) => m.ev !== undefined ? `${(m.ev * 100).toFixed(1)}%` : "N/A").join(", ")}`
      : "No markets available.",
    checkedAt: new Date().toISOString(),
  });
});

// ── Start ────────────────────────────────────────────────
const port = parseInt(config.PORT, 10);
console.log(`[bet-analyzer] Starting on port ${port}...`);

export default {
  port,
  fetch: app.fetch,
};
