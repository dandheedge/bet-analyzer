// ── Fixture ──────────────────────────────────────────────
export interface Fixture {
  id: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: string; // ISO 8601
  league: string;
  sport: string;
  externalIds: Record<string, string>; // provider -> id
}

// ── Market ───────────────────────────────────────────────
// One Market record per outcome (e.g. ML "home", Totals "over 2.5").
export type MarketType = "h2h" | "asian_handicap" | "totals_over_under" | "btts";

export interface Market {
  type: MarketType;
  selection: string; // "home" | "draw" | "away" | "over" | "under" | "yes" | "no"
  line?: number;
  bookmakerOdds: number; // best decimal price across configured bookmakers
  bookmaker?: string; // which book offered the best price
  impliedProbability: number;
  fairProbability?: number;
  ev?: number;
  kellyFraction?: number;
  recommendedStakeBand?: "small" | "medium" | "large" | "none";
}

// ── Bookmaker Availability ───────────────────────────────
export type AvailabilityStatus = "available" | "partial" | "unavailable";

export interface BookmakerAvailability {
  fixtureId: string;
  status: AvailabilityStatus;
  availableMarkets: MarketType[];
  checkedAt: string;
}

// ── Odds Snapshot ────────────────────────────────────────
export interface OddsSnapshot {
  fixtureId: string;
  provider: "odds-api-io";
  markets: Market[];
  fetchedAt: string;
}

// ── Analysis ─────────────────────────────────────────────
export type ValueVerdict = "good_bet" | "marginal" | "avoid";
export type ConfidenceLevel = "high" | "medium" | "low";

export interface LLMAnalysis {
  estimatedTrueProbability: number;
  valueVerdict: ValueVerdict;
  reasoningSummary: string;
  confidenceLevel: ConfidenceLevel;
  riskFlags: string[];
}

export interface AnalysisResult {
  fixture: Fixture;
  bookmakerAvailable: boolean;
  markets: Market[];
  verdict?: LLMAnalysis;
  alternatives: AlternativeFixture[];
  analyzedAt: string;
}

// ── Alternative ──────────────────────────────────────────
export interface AlternativeFixture {
  fixture: Fixture;
  topMarket: Market;
  valueIndicator: "good" | "neutral" | "poor";
}
