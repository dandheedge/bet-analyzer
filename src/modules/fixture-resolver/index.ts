import type { Fixture } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as SGO from "../../providers/sportsgameodds/index.ts";

/**
 * Resolve a natural language fixture query to a structured fixture.
 */
export async function resolveFixture(
  query: string,
  config: Config,
): Promise<{ fixture: Fixture | null; alternatives: Fixture[] }> {
  const sgoFixtures = await SGO.searchFixtures(query, config);

  if (sgoFixtures.length === 0) {
    return { fixture: null, alternatives: [] };
  }

  const best = sgoFixtures[0];
  const fixture: Fixture = {
    id: best.id,
    homeTeam: best.homeTeam,
    awayTeam: best.awayTeam,
    kickoff: best.startTime,
    league: best.league,
    sport: best.sport,
    externalIds: { sportsgameodds: best.id },
  };

  const alternatives = sgoFixtures.slice(1).map((f) => ({
    id: f.id,
    homeTeam: f.homeTeam,
    awayTeam: f.awayTeam,
    kickoff: f.startTime,
    league: f.league,
    sport: f.sport,
    externalIds: { sportsgameodds: f.id },
  }));

  return { fixture, alternatives };
}
