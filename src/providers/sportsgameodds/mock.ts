import type { SportsGameOddsFixture, SportsGameOddsMarket } from "./index.ts";

const MOCK_FIXTURES: SportsGameOddsFixture[] = [
  { id: "sgo-001", homeTeam: "England", awayTeam: "Argentina", startTime: "2026-07-20T19:00:00Z", league: "International Friendly", sport: "Soccer", leagueID: "INTL_FRIENDLY" },
  { id: "sgo-002", homeTeam: "Brazil", awayTeam: "France", startTime: "2026-07-21T20:00:00Z", league: "International Friendly", sport: "Soccer", leagueID: "INTL_FRIENDLY" },
  { id: "sgo-003", homeTeam: "Germany", awayTeam: "Spain", startTime: "2026-07-22T18:30:00Z", league: "UEFA Nations League", sport: "Soccer", leagueID: "UEFA_NATIONS" },
  { id: "sgo-004", homeTeam: "Lakers", awayTeam: "Celtics", startTime: "2026-07-19T23:00:00Z", league: "NBA", sport: "Basketball", leagueID: "NBA" },
  { id: "sgo-005", homeTeam: "Real Madrid", awayTeam: "Barcelona", startTime: "2026-07-23T21:00:00Z", league: "La Liga", sport: "Soccer", leagueID: "LA_LIGA" },
  { id: "sgo-006", homeTeam: "Chiefs", awayTeam: "49ers", startTime: "2026-08-01T18:00:00Z", league: "NFL", sport: "American Football", leagueID: "NFL" },
  { id: "sgo-007", homeTeam: "Djokovic", awayTeam: "Alcaraz", startTime: "2026-07-25T14:00:00Z", league: "Wimbledon", sport: "Tennis", leagueID: "TENNIS_ATP" },
  { id: "sgo-008", homeTeam: "Man City", awayTeam: "Liverpool", startTime: "2026-07-27T16:00:00Z", league: "Premier League", sport: "Soccer", leagueID: "EPL" },
  { id: "sgo-009", homeTeam: "PSG", awayTeam: "Bayern Munich", startTime: "2026-07-28T20:45:00Z", league: "Champions League", sport: "Soccer", leagueID: "UCL" },
  { id: "sgo-010", homeTeam: "Warriors", awayTeam: "Nuggets", startTime: "2026-07-20T02:00:00Z", league: "NBA", sport: "Basketball", leagueID: "NBA" },
];

interface MockMarketMap {
  [fixtureId: string]: SportsGameOddsMarket[];
}

const MOCK_MARKETS: MockMarketMap = {
  "sgo-001": [
    { type: "h2h", selection: "England", price: 2.10, line: undefined },
    { type: "h2h", selection: "Argentina", price: 3.50, line: undefined },
    { type: "h2h", selection: "Draw", price: 3.40, line: undefined },
    { type: "asian_handicap", selection: "England -0.5", price: 1.95, line: -0.5 },
    { type: "asian_handicap", selection: "Argentina +0.5", price: 1.90, line: 0.5 },
    { type: "total", selection: "Over 2.5", price: 1.85, line: 2.5 },
    { type: "total", selection: "Under 2.5", price: 1.95, line: 2.5 },
  ],
  "sgo-002": [
    { type: "h2h", selection: "Brazil", price: 2.30, line: undefined },
    { type: "h2h", selection: "France", price: 3.20, line: undefined },
    { type: "h2h", selection: "Draw", price: 3.10, line: undefined },
    { type: "asian_handicap", selection: "Brazil -0.25", price: 2.00, line: -0.25 },
    { type: "asian_handicap", selection: "France +0.25", price: 1.85, line: 0.25 },
  ],
  "sgo-003": [
    { type: "h2h", selection: "Germany", price: 2.50, line: undefined },
    { type: "h2h", selection: "Spain", price: 2.80, line: undefined },
    { type: "h2h", selection: "Draw", price: 3.20, line: undefined },
  ],
  "sgo-004": [
    { type: "h2h", selection: "Lakers", price: 1.80, line: undefined },
    { type: "h2h", selection: "Celtics", price: 2.05, line: undefined },
    { type: "spread", selection: "Lakers -4.5", price: 1.91, line: -4.5 },
    { type: "spread", selection: "Celtics +4.5", price: 1.91, line: 4.5 },
  ],
  "sgo-008": [
    { type: "h2h", selection: "Man City", price: 1.95, line: undefined },
    { type: "h2h", selection: "Liverpool", price: 3.80, line: undefined },
    { type: "h2h", selection: "Draw", price: 3.50, line: undefined },
    { type: "asian_handicap", selection: "Man City -0.5", price: 1.90, line: -0.5 },
    { type: "asian_handicap", selection: "Liverpool +0.5", price: 1.95, line: 0.5 },
  ],
};

const DEFAULT_MARKETS: SportsGameOddsMarket[] = [
  { type: "h2h", selection: "Home", price: 2.00, line: undefined },
  { type: "h2h", selection: "Away", price: 3.00, line: undefined },
  { type: "h2h", selection: "Draw", price: 3.25, line: undefined },
];

const ALIAS_MAP: Record<string, string> = {
  "man city": "Man City",
  "manchester city": "Man City",
  "man utd": "Manchester United",
  "liverpool fc": "Liverpool",
  "realmadrid": "Real Madrid",
  "madrid": "Real Madrid",
  "barca": "Barcelona",
  "fc barcelona": "Barcelona",
  "bayern": "Bayern Munich",
  "bayern munich": "Bayern Munich",
  "psg": "PSG",
  "chiefs": "Chiefs",
  "49ers": "49ers",
};

export async function searchFixtures(query: string): Promise<SportsGameOddsFixture[]> {
  const lower = query.toLowerCase();

  let results = MOCK_FIXTURES.filter(
    (f) =>
      f.homeTeam.toLowerCase().includes(lower) ||
      f.awayTeam.toLowerCase().includes(lower) ||
      f.league.toLowerCase().includes(lower) ||
      `${f.homeTeam} ${f.awayTeam}`.toLowerCase().includes(lower) ||
      `${f.awayTeam} ${f.homeTeam}`.toLowerCase().includes(lower) ||
      f.leagueID.toLowerCase().includes(lower) ||
      f.sport.toLowerCase().includes(lower),
  );

  if (results.length === 0) {
    for (const [alias, resolved] of Object.entries(ALIAS_MAP)) {
      if (lower.includes(alias)) {
        results = MOCK_FIXTURES.filter(
          (f) =>
            f.homeTeam.toLowerCase().includes(resolved.toLowerCase()) ||
            f.awayTeam.toLowerCase().includes(resolved.toLowerCase()),
        );
        break;
      }
    }
  }

  return results;
}

export async function getUpcomingFixtures(
  leagueIDs: string[],
  limit = 10,
): Promise<SportsGameOddsFixture[]> {
  return MOCK_FIXTURES
    .filter((f) => leagueIDs.length === 0 || leagueIDs.includes(f.leagueID))
    .slice(0, limit);
}

export async function getFixtureMarkets(fixtureId: string): Promise<SportsGameOddsMarket[]> {
  return MOCK_MARKETS[fixtureId] || DEFAULT_MARKETS;
}
