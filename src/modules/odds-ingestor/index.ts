import type { OddsSnapshot, Market, MarketType } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as StakeProvider from "../../providers/stake/index.ts";
import { impliedProbability } from "../../domain/math/index.ts";

/**
 * Fetch and normalize Stake odds for a fixture.
 * Optionally enrich with reference odds from secondary providers.
 */
export async function ingestOdds(
  fixtureId: string,
  config: Config,
): Promise<OddsSnapshot> {
  const stakeMarkets = await StakeProvider.getFixtureMarkets(fixtureId, config);

  const markets: Market[] = stakeMarkets.map((sm) => {
    const type = normalizeMarketType(sm.type);
    return {
      type: type || "h2h",
      line: sm.line,
      stakeOdds: sm.odds,
      impliedProbability: impliedProbability(sm.odds),
    };
  });

  return {
    fixtureId,
    provider: "stake",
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
