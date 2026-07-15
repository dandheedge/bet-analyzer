import type { Config } from "../../config/index.ts";

interface SportsGameOddsFixture {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeOdds?: number;
  awayOdds?: number;
  drawOdds?: number;
  kickoff: string;
  league: string;
}

/**
 * Search for fixtures from SportsGameOdds.
 * Used as a secondary/reference odds source.
 */
export async function searchFixtures(
  query: string,
  config: Config,
): Promise<SportsGameOddsFixture[]> {
  if (!config.SPORTSGAMEODDS_API_KEY) return [];

  const response = await fetch(
    `https://api.sportsgameodds.com/v1/fixtures/search?q=${encodeURIComponent(query)}`,
    {
      headers: {
        "x-api-key": config.SPORTSGAMEODDS_API_KEY,
        Accept: "application/json",
      },
    },
  );

  if (!response.ok) {
    console.warn(`SportsGameOdds API search failed: ${response.status}`);
    return [];
  }

  const data = await response.json();
  return normalizeFixtures(data);
}

function normalizeFixtures(data: unknown): SportsGameOddsFixture[] {
  if (!data || !Array.isArray(data)) return [];
  return data.map((f: Record<string, unknown>) => ({
    id: String(f.id || ""),
    homeTeam: String(f.home_team || f.homeTeam || ""),
    awayTeam: String(f.away_team || f.awayTeam || ""),
    homeOdds: f.home_odds ? Number(f.home_odds) : f.homeOdds ? Number(f.homeOdds) : undefined,
    awayOdds: f.away_odds ? Number(f.away_odds) : f.awayOdds ? Number(f.awayOdds) : undefined,
    drawOdds: f.draw_odds ? Number(f.draw_odds) : f.drawOdds ? Number(f.drawOdds) : undefined,
    kickoff: String(f.kickoff || f.start_time || f.startTime || ""),
    league: String(f.league || f.league_name || f.leagueName || ""),
  }));
}
