import type { Fixture } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import * as OddsAPIIO from "../../providers/odds-api-io/index.ts";

/**
 * Resolve a natural language fixture query to a structured fixture.
 */
export async function resolveFixture(
  query: string,
  config: Config,
): Promise<{ fixture: Fixture | null; alternatives: Fixture[] }> {
  const events = await OddsAPIIO.searchEvents(query, config);

  if (events.length === 0) {
    return { fixture: null, alternatives: [] };
  }

  const fixture = OddsAPIIO.toFixture(events[0]);
  const alternatives = events.slice(1).map(OddsAPIIO.toFixture);

  return { fixture, alternatives };
}

/**
 * Fetch a single fixture by its odds-api.io event ID.
 * Use this (not resolveFixture) when the ID is already known — resolveFixture is a text search.
 */
export async function resolveFixtureById(
  id: string,
  config: Config,
): Promise<Fixture | null> {
  const event = await OddsAPIIO.getEvent(id, config);
  return event ? OddsAPIIO.toFixture(event) : null;
}
