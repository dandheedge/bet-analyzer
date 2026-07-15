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
export type MarketType = "h2h" | "asian_handicap" | "totals_over_under" | "spread";

export interface Market {
  type: MarketType;
  line?: number;
  stakeOdds: number;       // decimal
  impliedProbability: number;
  fairProbability?: number;
  ev?: number;
  kellyFraction?: number;
  recommendedStakeBand?: "small" | "medium" | "large" | "none";
}

// ── Stake Availability ───────────────────────────────────
export type AvailabilityStatus = "available" | "partial" | "unavailable";

export interface StakeAvailability {
  fixtureId: string;
  status: AvailabilityStatus;
  availableMarkets: MarketType[];
  checkedAt: string;
}

// ── Odds Snapshot ────────────────────────────────────────
export interface OddsSnapshot {
  fixtureId: string;
  provider: "stake" | "sportsgameodds" | "oddsapi";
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
  stakeAvailable: boolean;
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

// ── Provider Types ───────────────────────────────────────
export interface StakeFixture {
  id: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  league: string;
  sport: string;
}

export interface StakeMarket {
  type: string;
  line?: number;
  odds: number;
}
