import type { Fixture, Market, AlternativeFixture } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as StakeProvider from "../../providers/stake/index.ts";

/**
 * Find alternative Stake fixtures when the requested fixture is unavailable
 * or assessed as poor value.
 */
export async function findAlternatives(
  fixture: Fixture,
  config: Config,
): Promise<AlternativeFixture[]> {
  // First try same sport
  const fixtures = await StakeProvider.getUpcomingFixtures(fixture.sport || "soccer", config, 20);

  // Filter out the requested fixture
  const filtered = fixtures.filter((f) => f.id !== fixture.id);

  // Take top 5
  const top = filtered.slice(0, 5);

  const alternatives: AlternativeFixture[] = [];
  for (const f of top) {
    const markets = await StakeProvider.getFixtureMarkets(f.id, config);
    const topMarket = markets.length > 0 ? {
      type: "h2h" as const,
      stakeOdds: markets[0].odds,
      impliedProbability: +(1 / markets[0].odds).toFixed(6),
    } : {
      type: "h2h" as const,
      stakeOdds: 0,
      impliedProbability: 0,
    };

    // Simple value indicator based on odds > 1.8 being "neutral"
    const valueIndicator: "good" | "neutral" | "poor" =
      topMarket.stakeOdds >= 2.5 ? "good"
      : topMarket.stakeOdds >= 1.5 ? "neutral"
      : "poor";

    alternatives.push({
      fixture: {
        id: f.id,
        homeTeam: f.homeTeam,
        awayTeam: f.awayTeam,
        kickoff: f.kickoff,
        league: f.league,
        sport: f.sport,
        externalIds: { stake: f.id },
      },
      topMarket,
      valueIndicator,
    });
  }

  return alternatives;
}
