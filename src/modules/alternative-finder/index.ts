import type { Fixture, AlternativeFixture, Market } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as OddsAPIIO from "../../providers/odds-api-io/index.ts";
import * as OddsIngestor from "../odds-ingestor/index.ts";
import { analyzeMarket } from "../../domain/math/index.ts";

/**
 * Find alternative fixtures when the requested fixture is unavailable or poor value.
 * Picks each alternative's best-EV outcome as its topMarket.
 */
export async function findAlternatives(
  fixture: Fixture,
  config: Config,
): Promise<AlternativeFixture[]> {
  const sport = fixture.sport || "football";
  const events = await OddsAPIIO.getUpcomingEvents(sport, config, { limit: 20 });
  const candidates = events.filter((e) => String(e.id) !== fixture.id).slice(0, 5);

  const alternatives: AlternativeFixture[] = [];
  for (const event of candidates) {
    const altFixture = OddsAPIIO.toFixture(event);
    const snapshot = await OddsIngestor.ingestOdds(altFixture.id, config);
    const topMarket = pickBestEvMarket(snapshot.markets) ?? placeholderMarket();

    alternatives.push({
      fixture: altFixture,
      topMarket,
      valueIndicator: valueIndicatorFromEv(topMarket.ev),
    });
  }

  return alternatives;
}

function pickBestEvMarket(markets: Market[]): Market | undefined {
  if (markets.length === 0) return undefined;
  let best: Market | undefined;
  let bestEv = -Infinity;
  for (const m of markets) {
    const ev = analyzeMarket(m.bookmakerOdds, m.fairProbability).ev ?? -Infinity;
    if (ev > bestEv) {
      bestEv = ev;
      best = { ...m, ...analyzeMarket(m.bookmakerOdds, m.fairProbability) };
    }
  }
  return best;
}

function placeholderMarket(): Market {
  return {
    type: "h2h",
    selection: "home",
    bookmakerOdds: 0,
    impliedProbability: 0,
    recommendedStakeBand: "none",
  };
}

function valueIndicatorFromEv(ev: number | undefined): "good" | "neutral" | "poor" {
  if (ev === undefined) return "poor";
  if (ev >= 0.03) return "good";
  if (ev >= 0) return "neutral";
  return "poor";
}
