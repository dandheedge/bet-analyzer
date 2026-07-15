import type { OddsSnapshot, Market, MarketType } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as SGO from "../../providers/sportsgameodds/index.ts";
import { impliedProbability } from "../../domain/math/index.ts";

/**
 * Fetch and normalize odds from the primary provider (SportsGameOdds).
 */
export async function ingestOdds(
  fixtureId: string,
  config: Config,
): Promise<OddsSnapshot> {
  const sgoMarkets = await SGO.getFixtureMarkets(fixtureId, config);

  const markets: Market[] = sgoMarkets.map((m) => {
    const type = normalizeMarketType(m.type);
    return {
      type: type || "h2h",
      line: m.line,
      stakeOdds: m.price,
      impliedProbability: impliedProbability(m.price),
    };
  });

  return {
    fixtureId,
    provider: "sportsgameodds",
    markets,
    fetchedAt: new Date().toISOString(),
  };
}

function normalizeMarketType(rawType: string): MarketType | null {
  const lower = rawType.toLowerCase();
  if (lower.includes("h2h") || lower.includes("head") || lower.includes("match_winner") || lower.includes("moneyline")) return "h2h";
  if (lower.includes("asian") || lower.includes("handicap") || lower.includes("ah")) return "asian_handicap";
  if (lower.includes("total") || lower.includes("over") || lower.includes("under") || lower.includes("ou")) return "totals_over_under";
  if (lower.includes("spread")) return "spread";
  return null;
}
