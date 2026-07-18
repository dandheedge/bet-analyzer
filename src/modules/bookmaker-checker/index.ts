import type { BookmakerAvailability, MarketType } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import { bookmakerList } from "../../config/index.ts";
import * as OddsAPIIO from "../../providers/odds-api-io/index.ts";

const PRIMARY_MARKETS: MarketType[] = ["h2h", "asian_handicap", "totals_over_under", "btts"];

/**
 * Check whether a fixture has active markets across the configured bookmakers.
 * Shares the per-event odds cache with the ingestor, so this is free within the TTL.
 */
export async function checkAvailability(
  fixtureId: string,
  config: Config,
): Promise<BookmakerAvailability> {
  const response = await OddsAPIIO.getOdds(fixtureId, config, bookmakerList(config));

  const available: MarketType[] = [];
  if (response) {
    for (const rows of Object.values(response.bookmakers)) {
      for (const m of rows) {
        const t = marketTypeFromName(m.name);
        if (t && !available.includes(t)) available.push(t);
      }
    }
  }

  const hasPrimary = available.some((t) => PRIMARY_MARKETS.includes(t));
  return {
    fixtureId,
    status: hasPrimary ? "available" : available.length > 0 ? "partial" : "unavailable",
    availableMarkets: available,
    checkedAt: new Date().toISOString(),
  };
}

function marketTypeFromName(name: string): MarketType | null {
  const n = name.toLowerCase();
  if (n === "ml") return "h2h";
  if (n === "spread") return "asian_handicap";
  if (n === "totals" || n === "goals over/under") return "totals_over_under";
  if (n === "both teams to score") return "btts";
  return null;
}
