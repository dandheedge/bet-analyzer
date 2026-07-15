import type { Config } from "../../config/index.ts";
import * as MockProvider from "./mock.ts";

// ── Types ────────────────────────────────────────────────
export interface SportsGameOddsFixture {
  id: string;
  homeTeam: string;
  awayTeam: string;
  startTime: string;
  league: string;
  sport: string;
  leagueID: string;
}

export interface SportsGameOddsMarket {
  type: string;       // "h2h" | "asian_handicap" | "spread" | "total"
  selection: string;  // e.g. "England", "Over 2.5", "Lakers -4.5"
  price: number;      // decimal odds
  line?: number;      // e.g. -0.5, 2.5
}

interface SGOResponse {
  data?: Array<Record<string, unknown>>;
  events?: Array<Record<string, unknown>>;
  markets?: Array<Record<string, unknown>>;
  error?: string;
}

// ── Provider ─────────────────────────────────────────────
function apiBase(): string {
  return "https://api.sportsgameodds.com/v1";
}

export async function searchFixtures(
  query: string,
  config: Config,
): Promise<SportsGameOddsFixture[]> {
  if (!config.SPORTSGAMEODDS_API_KEY) {
    return MockProvider.searchFixtures(query);
  }

  try {
    const res = await fetch(
      `${apiBase()}/events/search?q=${encodeURIComponent(query)}&oddsAvailable=true`,
      {
        headers: {
          "x-api-key": config.SPORTSGAMEODDS_API_KEY,
          Accept: "application/json",
        },
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: SGOResponse = await res.json();
    return normalizeFixtures(json);
  } catch (err) {
    console.warn(`SportsGameOdds search failed, falling back to mock:`, err);
    return MockProvider.searchFixtures(query);
  }
}

export async function getUpcomingFixtures(
  leagueIDs: string[],
  config: Config,
  limit = 20,
): Promise<SportsGameOddsFixture[]> {
  if (!config.SPORTSGAMEODDS_API_KEY) {
    return MockProvider.getUpcomingFixtures(leagueIDs, limit);
  }

  try {
    const params = new URLSearchParams();
    if (leagueIDs.length) params.set("leagueID", leagueIDs.join(","));
    params.set("oddsAvailable", "true");
    params.set("limit", String(limit));

    const res = await fetch(`${apiBase()}/events?${params}`, {
      headers: {
        "x-api-key": config.SPORTSGAMEODDS_API_KEY,
        Accept: "application/json",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: SGOResponse = await res.json();
    return normalizeFixtures(json);
  } catch (err) {
    console.warn(`SportsGameOdds upcoming failed, falling back to mock:`, err);
    return MockProvider.getUpcomingFixtures(leagueIDs, limit);
  }
}

export async function getFixtureMarkets(
  fixtureId: string,
  config: Config,
): Promise<SportsGameOddsMarket[]> {
  if (!config.SPORTSGAMEODDS_API_KEY) {
    return MockProvider.getFixtureMarkets(fixtureId);
  }

  try {
    const res = await fetch(`${apiBase()}/events/${encodeURIComponent(fixtureId)}/odds`, {
      headers: {
        "x-api-key": config.SPORTSGAMEODDS_API_KEY,
        Accept: "application/json",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json: SGOResponse = await res.json();
    return normalizeMarkets(json);
  } catch (err) {
    console.warn(`SportsGameOdds markets failed, falling back to mock:`, err);
    return MockProvider.getFixtureMarkets(fixtureId);
  }
}

// ── Normalizers ──────────────────────────────────────────
function normalizeFixtures(json: SGOResponse): SportsGameOddsFixture[] {
  const items = json.data || json.events || [];
  return items.map((e: Record<string, unknown>) => ({
    id: String(e.id || ""),
    homeTeam: String(e.home_team || e.homeTeam || ""),
    awayTeam: String(e.away_team || e.awayTeam || ""),
    startTime: String(e.start_time || e.startTime || e.commence_time || ""),
    league: String(e.league || e.league_name || e.leagueName || ""),
    sport: String(e.sport || e.activity || e.sport_title || ""),
    leagueID: String(e.league_id || e.leagueID || ""),
  }));
}

function normalizeMarkets(json: SGOResponse): SportsGameOddsMarket[] {
  const items = json.data || json.markets || [];
  return items.map((m: Record<string, unknown>) => ({
    type: String(m.type || m.market_type || m.marketType || "h2h"),
    selection: String(m.selection || m.name || m.outcome || ""),
    price: Number(m.price || m.odds || 0),
    line: m.line !== undefined ? Number(m.line) : undefined,
  }));
}

// ── League ID helpers ────────────────────────────────────
export function sportToLeagueIDs(sport: string): string[] {
  const map: Record<string, string[]> = {
    soccer: ["EPL", "LA_LIGA", "UCL", "UEFA_NATIONS", "INTL_FRIENDLY", "SERIE_A", "BUNDESLIGA"],
    basketball: ["NBA", "EUROLEAGUE"],
    american_football: ["NFL", "NCAAF"],
    tennis: ["TENNIS_ATP", "TENNIS_WTA"],
    mma: ["UFC"],
    baseball: ["MLB"],
  };
  return map[sport.toLowerCase()] || [];
}
