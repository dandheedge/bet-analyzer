import type { Fixture, Market, AlternativeFixture } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as SGO from "../../providers/sportsgameodds/index.ts";
import { impliedProbability } from "../../domain/math/index.ts";

/**
 * Find alternative fixtures when the requested fixture is unavailable or poor value.
 */
export async function findAlternatives(
  fixture: Fixture,
  config: Config,
): Promise<AlternativeFixture[]> {
  const leagueIDs = SGO.sportToLeagueIDs(fixture.sport || "soccer");
  const fixtures = await SGO.getUpcomingFixtures(leagueIDs, config, 20);

  const filtered = fixtures.filter((f) => f.id !== fixture.id);
  const top = filtered.slice(0, 5);

  const alternatives: AlternativeFixture[] = [];
  for (const f of top) {
    const markets = await SGO.getFixtureMarkets(f.id, config);
    const topMarket = markets.length > 0 ? markets[0] : { type: "h2h", selection: "", price: 2.0, line: undefined };

    const valueIndicator: "good" | "neutral" | "poor" =
      topMarket.price >= 2.5 ? "good"
      : topMarket.price >= 1.5 ? "neutral"
      : "poor";

    alternatives.push({
      fixture: {
        id: f.id,
        homeTeam: f.homeTeam,
        awayTeam: f.awayTeam,
        kickoff: f.startTime,
        league: f.league,
        sport: f.sport,
        externalIds: { sportsgameodds: f.id },
      },
      topMarket: {
        type: "h2h" as const,
        stakeOdds: topMarket.price,
        impliedProbability: impliedProbability(topMarket.price),
      },
      valueIndicator,
    });
  }

  return alternatives;
}
