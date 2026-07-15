import type { StakeFixture, StakeMarket } from "../../domain/entities/index.ts";

/**
 * Mock Stake provider — returns sample data for development and testing
 * when no real Stake API key is configured.
 */

const MOCK_FIXTURES: StakeFixture[] = [
  { id: "mock-001", homeTeam: "England", awayTeam: "Argentina", kickoff: "2026-07-20T19:00:00Z", league: "International Friendly", sport: "soccer" },
  { id: "mock-002", homeTeam: "Brazil", awayTeam: "France", kickoff: "2026-07-21T20:00:00Z", league: "International Friendly", sport: "soccer" },
  { id: "mock-003", homeTeam: "Germany", awayTeam: "Spain", kickoff: "2026-07-22T18:30:00Z", league: "UEFA Nations League", sport: "soccer" },
  { id: "mock-004", homeTeam: "Lakers", awayTeam: "Celtics", kickoff: "2026-07-19T23:00:00Z", league: "NBA Pre-Season", sport: "basketball" },
  { id: "mock-005", homeTeam: "Real Madrid", awayTeam: "Barcelona", kickoff: "2026-07-23T21:00:00Z", league: "La Liga", sport: "soccer" },
  { id: "mock-006", homeTeam: "Chiefs", awayTeam: "49ers", kickoff: "2026-08-01T18:00:00Z", league: "NFL Preseason", sport: "american_football" },
  { id: "mock-007", homeTeam: "Djokovic", awayTeam: "Alcaraz", kickoff: "2026-07-25T14:00:00Z", league: "Wimbledon", sport: "tennis" },
  { id: "mock-008", homeTeam: "Man City", awayTeam: "Liverpool", kickoff: "2026-07-27T16:00:00Z", league: "Premier League", sport: "soccer" },
  { id: "mock-009", homeTeam: "PSG", awayTeam: "Bayern Munich", kickoff: "2026-07-28T20:45:00Z", league: "Champions League", sport: "soccer" },
  { id: "mock-010", homeTeam: "Warriors", awayTeam: "Nuggets", kickoff: "2026-07-20T02:00:00Z", league: "NBA Pre-Season", sport: "basketball" },
];

interface MockMarketMap {
  [fixtureId: string]: StakeMarket[];
}

const MOCK_MARKETS: MockMarketMap = {
  "mock-001": [
    { type: "h2h_home", odds: 2.10 },
    { type: "h2h_away", odds: 3.50 },
    { type: "h2h_draw", odds: 3.40 },
    { type: "asian_handicap", line: -0.5, odds: 1.95 },
    { type: "asian_handicap", line: 0.5, odds: 1.90 },
    { type: "totals_over_under", line: 2.5, odds: 1.85 },
    { type: "totals_over_under", line: 2.5, odds: 1.95 },
  ],
  "mock-002": [
    { type: "h2h_home", odds: 2.30 },
    { type: "h2h_away", odds: 3.20 },
    { type: "h2h_draw", odds: 3.10 },
    { type: "asian_handicap", line: -0.25, odds: 2.00 },
    { type: "asian_handicap", line: 0.25, odds: 1.85 },
  ],
  "mock-003": [
    { type: "h2h_home", odds: 2.50 },
    { type: "h2h_away", odds: 2.80 },
    { type: "h2h_draw", odds: 3.20 },
  ],
  "mock-004": [
    { type: "h2h_home", odds: 1.80 },
    { type: "h2h_away", odds: 2.05 },
  ],
  "mock-008": [
    { type: "h2h_home", odds: 1.95 },
    { type: "h2h_away", odds: 3.80 },
    { type: "h2h_draw", odds: 3.50 },
    { type: "asian_handicap", line: -0.5, odds: 1.90 },
    { type: "asian_handicap", line: 0.5, odds: 1.95 },
  ],
};

function normalizeFixture(raw: StakeFixture): StakeFixture {
  return raw;
}

export async function searchFixtures(query: string): Promise<StakeFixture[]> {
  const lower = query.toLowerCase();
  const results = MOCK_FIXTURES.filter(
    (f) =>
      f.homeTeam.toLowerCase().includes(lower) ||
      f.awayTeam.toLowerCase().includes(lower) ||
      f.league.toLowerCase().includes(lower) ||
      `${f.homeTeam} ${f.awayTeam}`.toLowerCase().includes(lower) ||
      `${f.awayTeam} ${f.homeTeam}`.toLowerCase().includes(lower),
  );

  // Also check aliases
  const aliasMap: Record<string, string> = {
    "man city": "Man City",
    "manchester city": "Man City",
    "man utd": "Man City",
    "liverpool fc": "Liverpool",
    "realmadrid": "Real Madrid",
    "madrid": "Real Madrid",
    "barca": "Barcelona",
    "fc barcelona": "Barcelona",
    "bayern": "Bayern Munich",
    "psg": "PSG",
  };

  // If no results from direct match, try aliases
  if (results.length === 0) {
    for (const [alias, resolved] of Object.entries(aliasMap)) {
      if (lower.includes(alias)) {
        return MOCK_FIXTURES.filter((f) =>
          f.homeTeam.toLowerCase().includes(resolved.toLowerCase()) ||
          f.awayTeam.toLowerCase().includes(resolved.toLowerCase()),
        );
      }
    }
  }

  return results.map(normalizeFixture);
}

export async function getUpcomingFixtures(sport: string, limit = 20): Promise<StakeFixture[]> {
  return MOCK_FIXTURES.filter((f) => f.sport === sport || sport === "all")
    .slice(0, limit)
    .map(normalizeFixture);
}

export async function getFixtureMarkets(fixtureId: string): Promise<StakeMarket[]> {
  return MOCK_MARKETS[fixtureId] || MOCK_MARKETS["mock-001"] || [];
}
