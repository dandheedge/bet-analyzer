// Deterministic betting math — all functions are pure and independently testable.

/**
 * Convert decimal odds to implied probability.
 * 1 / decimalOdds
 */
export function impliedProbability(decimalOdds: number): number {
  if (decimalOdds <= 1) return 1;
  return +(1 / decimalOdds).toFixed(6);
}

/**
 * Devig two-outcome market using the basic additive method.
 * Returns fair probabilities that sum to 1.
 */
export function devigTwoOutcome(oddsA: number, oddsB: number): { fairProbA: number; fairProbB: number } {
  const impA = impliedProbability(oddsA);
  const impB = impliedProbability(oddsB);
  const vig = impA + impB - 1;
  if (vig <= 0) return { fairProbA: impA, fairProbB: impB };
  return {
    fairProbA: +(impA / (impA + impB)).toFixed(6),
    fairProbB: +(impB / (impA + impB)).toFixed(6),
  };
}

/**
 * Devig a three-outcome (1X2) market using the basic additive method.
 * Returns fair probabilities that sum to 1.
 */
export function devigThreeOutcome(
  oddsH: number,
  oddsD: number,
  oddsA: number,
): { fairHome: number; fairDraw: number; fairAway: number } {
  const impH = impliedProbability(oddsH);
  const impD = impliedProbability(oddsD);
  const impA = impliedProbability(oddsA);
  const sum = impH + impD + impA;
  if (sum <= 0) return { fairHome: 0, fairDraw: 0, fairAway: 0 };
  return {
    fairHome: +(impH / sum).toFixed(6),
    fairDraw: +(impD / sum).toFixed(6),
    fairAway: +(impA / sum).toFixed(6),
  };
}

/**
 * Fair odds from fair probability.
 */
export function fairOdds(fairProbability: number): number {
  if (fairProbability <= 0) return Infinity;
  return +(1 / fairProbability).toFixed(4);
}

/**
 * Expected value as a decimal (e.g., 0.05 = 5% edge).
 * EV = (fairProb * decimalOdds) - 1
 */
export function expectedValue(fairProbability: number, decimalOdds: number): number {
  return +((fairProbability * decimalOdds) - 1).toFixed(6);
}

/**
 * Fractional Kelly stake suggestion.
 * f* = (p * (b + 1) - 1) / b   where b = decimalOdds - 1
 * Returns a fraction of bankroll (0–1). Negative means no bet.
 * For multi-outcome markets, uses simplified Kelly (p*b - q)/b.
 */
export function fractionalKelly(fairProbability: number, decimalOdds: number): number {
  const b = decimalOdds - 1;
  if (b <= 0) return 0;
  const kelly = (fairProbability * (b + 1) - 1) / b;
  return +Math.max(0, kelly).toFixed(6);
}

/**
 * Recommended stake band based on fractional Kelly.
 */
export function stakeBand(kellyFraction: number): "large" | "medium" | "small" | "none" {
  if (kellyFraction >= 0.05) return "large";
  if (kellyFraction >= 0.02) return "medium";
  if (kellyFraction > 0) return "small";
  return "none";
}

/**
 * Full analysis for a single market outcome.
 */
export interface MarketAnalysis {
  impliedProbability: number;
  fairProbability?: number;
  fairOdds?: number;
  ev?: number;
  kellyFraction?: number;
  recommendedStakeBand: "large" | "medium" | "small" | "none";
}

export function analyzeMarket(
  bookmakerOdds: number,
  fairProbability?: number,
): MarketAnalysis {
  const imp = impliedProbability(bookmakerOdds);
  let fp = fairProbability;
  let ev: number | undefined;
  let kelly: number | undefined;
  let band: "large" | "medium" | "small" | "none" = "none";

  if (fp !== undefined) {
    ev = expectedValue(fp, bookmakerOdds);
    kelly = fractionalKelly(fp, bookmakerOdds);
    band = stakeBand(kelly);
  }

  return {
    impliedProbability: imp,
    fairProbability: fp,
    fairOdds: fp ? fairOdds(fp) : undefined,
    ev,
    kellyFraction: kelly,
    recommendedStakeBand: band,
  };
}
