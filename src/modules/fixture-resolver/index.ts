import type { Fixture } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as StakeProvider from "../../providers/stake/index.ts";

/**
 * Resolve a natural language fixture query to a structured fixture.
 * Uses Stake API search, with fuzzy matching fallback.
 */
export async function resolveFixture(
  query: string,
  config: Config,
): Promise<{ fixture: Fixture | null; alternatives: Fixture[] }> {
  // Search Stake for the fixture
  const stakeFixtures = await StakeProvider.searchFixtures(query, config);

  if (stakeFixtures.length === 0) {
    return { fixture: null, alternatives: [] };
  }

  // Best match is the first result
  const best = stakeFixtures[0];
  const fixture: Fixture = {
    id: best.id,
    homeTeam: best.homeTeam,
    awayTeam: best.awayTeam,
    kickoff: best.kickoff,
    league: best.league,
    sport: best.sport,
    externalIds: { stake: best.id },
  };

  // Remaining results as alternatives
  const alternatives = stakeFixtures.slice(1).map((f) => ({
    id: f.id,
    homeTeam: f.homeTeam,
    awayTeam: f.awayTeam,
    kickoff: f.kickoff,
    league: f.league,
    sport: f.sport,
    externalIds: { stake: f.id },
  }));

  return { fixture, alternatives };
}
