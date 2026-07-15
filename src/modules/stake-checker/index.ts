import type { StakeAvailability, MarketType } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as StakeProvider from "../../providers/stake/index.ts";

const PRIMARY_MARKETS: MarketType[] = ["asian_handicap", "h2h", "totals_over_under"];

/**
 * Check Stake availability for a resolved fixture.
 */
export async function checkStakeAvailability(
  fixtureId: string,
  config: Config,
): Promise<StakeAvailability> {
  const markets = await StakeProvider.getFixtureMarkets(fixtureId, config);

  if (markets.length === 0) {
    return {
      fixtureId,
      status: "unavailable",
      availableMarkets: [],
      checkedAt: new Date().toISOString(),
    };
  }

  const availableTypes: MarketType[] = [];
  for (const market of markets) {
    const normalizedType = normalizeMarketType(market.type);
    if (normalizedType && !availableTypes.includes(normalizedType)) {
      availableTypes.push(normalizedType);
    }
  }

  // Check if any primary market is available
  const hasPrimary = availableTypes.some((t) => PRIMARY_MARKETS.includes(t));

  return {
    fixtureId,
    status: hasPrimary ? "available" : availableTypes.length > 0 ? "partial" : "unavailable",
    availableMarkets: availableTypes,
    checkedAt: new Date().toISOString(),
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
