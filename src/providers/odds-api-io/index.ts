import type { Config } from "../../config/index.ts";
import { bookmakerList } from "../../config/index.ts";
import type { Fixture } from "../../domain/entities/index.ts";

const API_BASE = "https://api.odds-api.io/v3";
const ODDS_CACHE_TTL_MS = 60_000; // free tier: 100 req / ~2min — cache hard.

// ── Types (mirror verified odds-api.io JSON shapes) ──────
export interface OddsAPIIOSport {
  name: string;
  slug: string;
}

export interface OddsAPIIOLeague {
  name: string;
  slug: string;
}

export interface OddsAPIIOEvent {
  id: number;
  home: string;
  away: string;
  homeId?: number;
  awayId?: number;
  date: string;
  status: "pending" | "live" | "settled";
  sport: OddsAPIIOSport;
  league?: OddsAPIIOLeague;
  scores?: Record<string, unknown>;
}

/** One market row from a bookmaker. `odds` shape varies by market name. */
export interface OddsAPIIOMarket {
  name: string;
  updatedAt?: string;
  odds: Array<Record<string, string | number>>;
}

export interface OddsAPIIOOddsResponse {
  id: number;
  home: string;
  away: string;
  date: string;
  status: string;
  sport: OddsAPIIOSport;
  league?: OddsAPIIOLeague;
  urls?: Record<string, string>;
  bookmakerIds?: Record<string, string>;
  bookmakers: Record<string, OddsAPIIOMarket[]>;
}

// ── Sport slug boundary map ──────────────────────────────
// Accept legacy/internal slugs and normalize to odds-api.io slugs.
const SPORT_SLUG_MAP: Record<string, string> = {
  football: "football",
  soccer: "football",
  basketball: "basketball",
  baseball: "baseball",
  tennis: "tennis",
  "american-football": "american-football",
  american_football: "american-football",
  nfl: "american-football",
  "ice-hockey": "ice-hockey",
  hockey: "ice-hockey",
  mma: "mixed-martial-arts",
  "mixed-martial-arts": "mixed-martial-arts",
};

export function normalizeSportSlug(input: string): string {
  const key = (input || "").trim().toLowerCase();
  return SPORT_SLUG_MAP[key] || key;
}

// ── Cache ────────────────────────────────────────────────
const oddsCache = new Map<string, { ts: number; data: OddsAPIIOOddsResponse }>();

export function clearCache(): void {
  oddsCache.clear();
}

// ── HTTP helpers ─────────────────────────────────────────
async function getJson<T>(path: string, config: Config): Promise<T | null> {
  const sep = path.includes("?") ? "&" : "?";
  const url = `${API_BASE}${path}${sep}apiKey=${encodeURIComponent(config.ODDS_API_KEY)}`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) {
      console.warn(`[odds-api-io] ${path} failed: HTTP ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    console.warn(`[odds-api-io] ${path} error:`, err instanceof Error ? err.message : err);
    return null;
  }
}

// ── Endpoints ────────────────────────────────────────────
export async function getUpcomingEvents(
  sportSlug: string,
  config: Config,
  opts: { status?: string; limit?: number } = {},
): Promise<OddsAPIIOEvent[]> {
  const sport = normalizeSportSlug(sportSlug);
  const params = new URLSearchParams({ sport });
  params.set("status", opts.status || "pending,live");
  params.set("limit", String(opts.limit ?? 20));
  const data = await getJson<OddsAPIIOEvent[]>(`/events?${params}`, config);
  return Array.isArray(data) ? data : [];
}

export async function searchEvents(query: string, config: Config): Promise<OddsAPIIOEvent[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const params = new URLSearchParams({ query: q });
  const data = await getJson<OddsAPIIOEvent[]>(`/events/search?${params}`, config);
  return Array.isArray(data) ? data : [];
}

export async function getEvent(id: string, config: Config): Promise<OddsAPIIOEvent | null> {
  return getJson<OddsAPIIOEvent>(`/events/${encodeURIComponent(id)}`, config);
}

/**
 * Get odds for an event from the configured bookmakers.
 * Cached per eventId for ODDS_CACHE_TTL_MS. Bookmakers default to config.BOOKMAKERS.
 */
export async function getOdds(
  eventId: string,
  config: Config,
  bookmakers?: string[],
): Promise<OddsAPIIOOddsResponse | null> {
  const cached = oddsCache.get(eventId);
  if (cached && Date.now() - cached.ts < ODDS_CACHE_TTL_MS) {
    return cached.data;
  }

  const books = (bookmakers && bookmakers.length ? bookmakers : bookmakerList(config)).join(",");
  const params = new URLSearchParams({
    eventId,
    bookmakers: books,
  });
  const data = await getJson<OddsAPIIOOddsResponse>(`/odds?${params}`, config);
  if (data) oddsCache.set(eventId, { ts: Date.now(), data });
  return data;
}

// ── Normalizer ───────────────────────────────────────────
export function toFixture(event: OddsAPIIOEvent): Fixture {
  return {
    id: String(event.id),
    homeTeam: event.home,
    awayTeam: event.away,
    kickoff: event.date,
    league: event.league?.name ?? "",
    sport: event.sport.slug,
    externalIds: { "odds-api-io": String(event.id) },
  };
}
