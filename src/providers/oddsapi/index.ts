import type { Config } from "../../config/index.ts";

interface OddsAPIFixture {
  id: string;
  sportKey: string;
  sportTitle: string;
  commenceTime: string;
  homeTeam: string;
  awayTeam: string;
  bookmakers: Array<{
    key: string;
    title: string;
    markets: Array<{
      key: string;
      outcomes: Array<{
        name: string;
        price: number;
      }>;
    }>;
  }>;
}

/**
 * Fetch odds from The Odds API.
 * Used as reference odds provider.
 */
export async function getOdds(
  sport: string,
  config: Config,
): Promise<OddsAPIFixture[]> {
  if (!config.ODDS_API_KEY) return [];

  const response = await fetch(
    `https://api.the-odds-api.com/v4/sports/${encodeURIComponent(sport)}/odds?apiKey=${config.ODDS_API_KEY}&regions=us&markets=h2h&oddsFormat=decimal`,
  );

  if (!response.ok) {
    console.warn(`Odds API failed: ${response.status}`);
    return [];
  }

  return await response.json();
}
