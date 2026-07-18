import type { OddsSnapshot, Market, MarketType } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";
import { bookmakerList } from "../../config/index.ts";
import * as OddsAPIIO from "../../providers/odds-api-io/index.ts";
import { impliedProbability, devigTwoOutcome, devigThreeOutcome } from "../../domain/math/index.ts";
import type { OddsAPIIOOddsResponse, OddsAPIIOMarket } from "../../providers/odds-api-io/index.ts";

/**
 * Fetch odds for a fixture and normalize to per-outcome Markets.
 *
 * Consensus model: for each market, devig per bookmaker, average the fair
 * probabilities across books (consensus true-prob estimate), and take the best
 * price across books as bookmakerOdds. EV/Kelly/band are filled by the caller
 * via analyzeMarket(bookmakerOdds, fairProbability) — this module sets those two.
 */
export async function ingestOdds(
  fixtureId: string,
  config: Config,
): Promise<OddsSnapshot> {
  const books = bookmakerList(config);
  const response = await OddsAPIIO.getOdds(fixtureId, config, books);

  const markets: Market[] = [];
  if (response) {
    markets.push(...buildMatchResult(response, books));
    markets.push(...buildAsianHandicap(response, books));
    markets.push(...buildTotals(response, books));
    markets.push(...buildBTTS(response, books));
  }

  return {
    fixtureId,
    provider: "odds-api-io",
    markets,
    fetchedAt: new Date().toISOString(),
  };
}

// ── Market builders ──────────────────────────────────────
type PriceEntry = { book: string; odds: number };

function num(v: string | number | undefined): number {
  return typeof v === "number" ? v : parseFloat(String(v ?? "0"));
}

function findMarket(response: OddsAPIIOOddsResponse, books: string[], predicate: (name: string) => boolean): Map<string, OddsAPIIOMarket> {
  // book -> first market row whose name matches
  const out = new Map<string, OddsAPIIOMarket>();
  for (const book of books) {
    const rows = response.bookmakers[book];
    if (!rows) continue;
    const hit = rows.find((m) => predicate(m.name));
    if (hit) out.set(book, hit);
  }
  return out;
}

function avg(nums: number[]): number {
  if (!nums.length) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function bestPrice(entries: PriceEntry[]): { odds: number; book?: string } {
  if (!entries.length) return { odds: 0 };
  const top = entries.reduce((a, b) => (b.odds > a.odds ? b : a));
  return { odds: top.odds, book: top.book };
}

function makeMarket(
  type: MarketType,
  selection: string,
  odds: number,
  fairProbability: number,
  book: string | undefined,
  line?: number,
): Market {
  return {
    type,
    selection,
    line,
    bookmakerOdds: odds,
    bookmaker: book,
    impliedProbability: impliedProbability(odds),
    fairProbability,
  };
}

// ML — 1X2 (3-way when draw present) or 2-way moneyline.
function buildMatchResult(response: OddsAPIIOOddsResponse, books: string[]): Market[] {
  const perBook = findMarket(response, books, (n) => n.toUpperCase() === "ML");
  if (perBook.size === 0) return [];

  const homePrices: PriceEntry[] = [];
  const drawPrices: PriceEntry[] = [];
  const awayPrices: PriceEntry[] = [];
  const fairHome: number[] = [];
  const fairDraw: number[] = [];
  const fairAway: number[] = [];

  for (const [book, m] of perBook) {
    const row = m.odds[0];
    if (!row) continue;
    const h = num(row.home);
    const a = num(row.away);
    if (!h || !a) continue;
    homePrices.push({ book, odds: h });
    awayPrices.push({ book, odds: a });
    if (row.draw !== undefined) {
      const d = num(row.draw);
      if (d) {
        drawPrices.push({ book, odds: d });
        const dev = devigThreeOutcome(h, d, a);
        fairHome.push(dev.fairHome);
        fairDraw.push(dev.fairDraw);
        fairAway.push(dev.fairAway);
        continue;
      }
    }
    // 2-way moneyline (no draw)
    const dev = devigTwoOutcome(h, a);
    fairHome.push(dev.fairProbA);
    fairAway.push(dev.fairProbB);
  }

  const out: Market[] = [];
  const bestH = bestPrice(homePrices);
  if (bestH.odds) out.push(makeMarket("h2h", "home", bestH.odds, avg(fairHome), bestH.book));
  const bestD = bestPrice(drawPrices);
  if (bestD.odds) out.push(makeMarket("h2h", "draw", bestD.odds, avg(fairDraw), bestD.book));
  const bestA = bestPrice(awayPrices);
  if (bestA.odds) out.push(makeMarket("h2h", "away", bestA.odds, avg(fairAway), bestA.book));
  return out;
}

// Asian Handicap ("Spread") — canonical line = modal hdp across books (tie: smallest |hdp|).
function buildAsianHandicap(response: OddsAPIIOOddsResponse, books: string[]): Market[] {
  return buildLineMarket(response, books, "asian_handicap", (n) => n.toLowerCase() === "spread", "home", "away");
}

// Totals — canonical line as above. Prefer "Totals", fall back to "Goals Over/Under".
function buildTotals(response: OddsAPIIOOddsResponse, books: string[]): Market[] {
  return buildLineMarket(
    response,
    books,
    "totals_over_under",
    (n) => n.toLowerCase() === "totals" || n.toLowerCase() === "goals over/under",
    "over",
    "under",
  );
}

function buildLineMarket(
  response: OddsAPIIOOddsResponse,
  books: string[],
  type: MarketType,
  nameMatch: (n: string) => boolean,
  sideA: string,
  sideB: string,
): Market[] {
  // book -> all matching market rows (a book may carry multiple hdp lines)
  const rowsByBook = new Map<string, OddsAPIIOMarket[]>();
  for (const book of books) {
    const rows = response.bookmakers[book];
    if (!rows) continue;
    const matches = rows.filter((m) => nameMatch(m.name));
    if (matches.length) rowsByBook.set(book, matches);
  }
  if (rowsByBook.size === 0) return [];

  // Pick canonical line: most frequent hdp across books, tie-break smallest |hdp|.
  const hdpCount = new Map<number, number>();
  for (const rows of rowsByBook.values()) {
    for (const r of rows) {
      const hdp = num(r.odds[0]?.hdp);
      if (hdp) hdpCount.set(hdp, (hdpCount.get(hdp) ?? 0) + 1);
    }
  }
  if (hdpCount.size === 0) return [];
  const canonicalLine = [...hdpCount.entries()].sort(
    (a, b) => b[1] - a[1] || Math.abs(a[0]) - Math.abs(b[0]),
  )[0][0];

  const pricesA: PriceEntry[] = [];
  const pricesB: PriceEntry[] = [];
  const fairA: number[] = [];
  const fairB: number[] = [];

  for (const [book, rows] of rowsByBook) {
    const row = rows.find((r) => num(r.odds[0]?.hdp) === canonicalLine)?.odds[0];
    if (!row) continue;
    const oddsA = num(row[sideA]);
    const oddsB = num(row[sideB]);
    if (!oddsA || !oddsB) continue;
    pricesA.push({ book, odds: oddsA });
    pricesB.push({ book, odds: oddsB });
    const dev = devigTwoOutcome(oddsA, oddsB);
    fairA.push(dev.fairProbA);
    fairB.push(dev.fairProbB);
  }

  const out: Market[] = [];
  const bestA = bestPrice(pricesA);
  const bestB = bestPrice(pricesB);
  if (bestA.odds) out.push(makeMarket(type, sideA, bestA.odds, avg(fairA), bestA.book, canonicalLine));
  if (bestB.odds) out.push(makeMarket(type, sideB, bestB.odds, avg(fairB), bestB.book, canonicalLine));
  return out;
}

// Both Teams To Score — 2-way yes/no.
function buildBTTS(response: OddsAPIIOOddsResponse, books: string[]): Market[] {
  const perBook = findMarket(response, books, (n) => n.toLowerCase() === "both teams to score");
  if (perBook.size === 0) return [];

  const yesPrices: PriceEntry[] = [];
  const noPrices: PriceEntry[] = [];
  const fairYes: number[] = [];
  const fairNo: number[] = [];

  for (const [book, m] of perBook) {
    const row = m.odds[0];
    if (!row) continue;
    const y = num(row.yes);
    const n = num(row.no);
    if (!y || !n) continue;
    yesPrices.push({ book, odds: y });
    noPrices.push({ book, odds: n });
    const dev = devigTwoOutcome(y, n);
    fairYes.push(dev.fairProbA);
    fairNo.push(dev.fairProbB);
  }

  const out: Market[] = [];
  const bestY = bestPrice(yesPrices);
  const bestN = bestPrice(noPrices);
  if (bestY.odds) out.push(makeMarket("btts", "yes", bestY.odds, avg(fairYes), bestY.book));
  if (bestN.odds) out.push(makeMarket("btts", "no", bestN.odds, avg(fairNo), bestN.book));
  return out;
}
