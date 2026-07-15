import type { Config } from "../../config/index.ts";
import type { StakeFixture, StakeMarket } from "../../domain/entities/index.ts";
import * as MockProvider from "./mock.ts";

interface StakeAPIConfig {
  baseUrl: string;
  apiKey: string;
}

function getConfig(config: Config): StakeAPIConfig {
  return {
    baseUrl: config.STAKE_BASE_URL,
    apiKey: config.STAKE_API_KEY,
  };
}

export async function searchFixtures(
  query: string,
  config: Config,
): Promise<StakeFixture[]> {
  const { baseUrl, apiKey } = getConfig(config);

  // Fallback to mock when no API key configured
  if (!apiKey) {
    return MockProvider.searchFixtures(query);
  }

  const response = await fetch(`${baseUrl}/v2/sports/fixtures/search?q=${encodeURIComponent(query)}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });

  if (!response.ok) {
    console.warn(`Stake API search failed (${response.status}), falling back to mock`);
    return MockProvider.searchFixtures(query);
  }

  const data = await response.json();
  return normalizeFixtures(data);
}

export async function getUpcomingFixtures(
  sport: string,
  config: Config,
  limit = 20,
): Promise<StakeFixture[]> {
  const { baseUrl, apiKey } = getConfig(config);

  if (!apiKey) {
    return MockProvider.getUpcomingFixtures(sport, limit);
  }

  const response = await fetch(
    `${baseUrl}/v2/sports/${encodeURIComponent(sport)}/fixtures/upcoming?limit=${limit}`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    },
  );

  if (!response.ok) {
    console.warn(`Stake API upcoming fixtures failed (${response.status}), falling back to mock`);
    return MockProvider.getUpcomingFixtures(sport, limit);
  }

  const data = await response.json();
  return normalizeFixtures(data);
}

export async function getFixtureMarkets(
  fixtureId: string,
  config: Config,
): Promise<StakeMarket[]> {
  const { baseUrl, apiKey } = getConfig(config);

  if (!apiKey) {
    return MockProvider.getFixtureMarkets(fixtureId);
  }

  const response = await fetch(
    `${baseUrl}/v2/fixtures/${encodeURIComponent(fixtureId)}/markets`,
    {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    },
  );

  if (!response.ok) {
    console.warn(`Stake API markets failed (${response.status}), falling back to mock`);
    return MockProvider.getFixtureMarkets(fixtureId);
  }

  const data = await response.json();
  return normalizeMarkets(data);
}

function normalizeFixtures(data: unknown): StakeFixture[] {
  if (!data || !Array.isArray(data)) return [];
  return data.map((f: Record<string, unknown>) => ({
    id: String(f.id || ""),
    homeTeam: String(f.home_team || f.homeTeam || ""),
    awayTeam: String(f.away_team || f.awayTeam || ""),
    kickoff: String(f.kickoff || f.start_time || f.startTime || ""),
    league: String(f.league || f.league_name || f.leagueName || ""),
    sport: String(f.sport || f.sport_name || f.sportName || ""),
  }));
}

function normalizeMarkets(data: unknown): StakeMarket[] {
  if (!data || !Array.isArray(data)) return [];
  return data.map((m: Record<string, unknown>) => ({
    type: String(m.type || m.market_type || m.marketType || ""),
    line: m.line !== undefined ? Number(m.line) : undefined,
    odds: Number(m.odds || m.price || 0),
  }));
}
