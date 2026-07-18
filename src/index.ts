import { Hono } from "hono";
import { cors } from "hono/cors";
import { loadConfig, validateConfig } from "./config/index.ts";
import * as FixtureResolver from "./modules/fixture-resolver/index.ts";
import * as MarketChecker from "./modules/bookmaker-checker/index.ts";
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

console.log(`[bet-analyzer] Config OK — ${config.DEEPSEEK_MODEL} / odds-api-io · books: ${config.BOOKMAKERS}`);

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
  if (!query) return c.json({ error: "query is required" }, 400);

  const { fixture, alternatives } = await FixtureResolver.resolveFixture(query, config);
  if (!fixture) return c.json({ found: false, message: `No fixture found matching "${query}"`, alternatives: [] });

  return c.json({ found: true, fixture, alternatives });
});

// ── Tool: Availability Check ─────────────────────────────
app.get("/tools/fixture/:id/availability", async (c) => {
  const id = c.req.param("id");
  const availability = await MarketChecker.checkAvailability(id, config);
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

  const availability = await MarketChecker.checkAvailability(id, config);
  if (availability.status === "unavailable") {
    const mockFixture = { id, homeTeam: "", awayTeam: "", kickoff: "", league: "", sport: "", externalIds: {} };
    const alternatives = await AlternativeFinder.findAlternatives(mockFixture, config);
    return c.json({
      fixture: mockFixture, bookmakerAvailable: false, markets: [], verdict: null, alternatives,
      analyzedAt: new Date().toISOString(),
    } satisfies AnalysisResult);
  }

  const snapshot = await OddsIngestor.ingestOdds(id, config);
  const markets = snapshot.markets.map((m) => ({ ...m, ...analyzeMarket(m.bookmakerOdds, m.fairProbability) }));

  // Fetch fixture details for LLM context (by ID — resolveFixture is a text search)
  const fixtureInfo = await FixtureResolver.resolveFixtureById(id, config)
    || { id, homeTeam: "Unknown", awayTeam: "Unknown", kickoff: "", league: "", sport: "", externalIds: {} };

  let verdict: LLMAnalysis | undefined;
  const firstMarket = markets[0];
  if (firstMarket) {
    try {
      verdict = await analyzeWithLLM({
        homeTeam: fixtureInfo.homeTeam,
        awayTeam: fixtureInfo.awayTeam,
        league: fixtureInfo.league,
        sport: fixtureInfo.sport,
        kickoff: fixtureInfo.kickoff,
        marketType: firstMarket.type,
        bookmakerOdds: firstMarket.bookmakerOdds,
        impliedProbability: firstMarket.impliedProbability,
        fairProbability: firstMarket.fairProbability,
        ev: firstMarket.ev,
      }, config);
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

  return c.json({
    fixture: fixtureInfo, bookmakerAvailable: true, markets, verdict, alternatives: [],
    analyzedAt: new Date().toISOString(),
  } satisfies AnalysisResult);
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
  const availability = await MarketChecker.checkAvailability(id, config);
  const snapshot = await OddsIngestor.ingestOdds(id, config);

  const topMarkets = snapshot.markets.slice(0, 3).map((m) => ({
    type: m.type, line: m.line, odds: m.bookmakerOdds,
    ev: analyzeMarket(m.bookmakerOdds, m.fairProbability).ev,
    verdict: analyzeMarket(m.bookmakerOdds, m.fairProbability).recommendedStakeBand,
  }));

  return c.json({
    fixtureId: id, bookmakerAvailable: availability.status !== "unavailable", topMarkets,
    summary: topMarkets.length > 0
      ? `${topMarkets.length} market(s) available. Best EV: ${topMarkets.map((m) => m.ev !== undefined ? `${(m.ev * 100).toFixed(1)}%` : "N/A").join(", ")}`
      : "No markets available.",
    checkedAt: new Date().toISOString(),
  });
});

// ── Start ────────────────────────────────────────────────
const port = parseInt(config.PORT, 10);
console.log(`[bet-analyzer] Starting on port ${port}...`);

export default { port, fetch: app.fetch };
