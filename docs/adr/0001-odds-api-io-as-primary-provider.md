# ADR-0001: odds-api.io as the primary (and only) odds provider

- **Status:** Accepted
- **Date:** 2026-07-18
- **Supersedes:** the SportsGameOdds-as-primary arrangement (commit `e72044b`) and the dead The Odds API (`the-odds-api.com`) reference provider.

## Context

The analyzer had accumulated three odds sources with overlapping names and inconsistent wiring:

1. **SportsGameOdds** (`api.sportsgameodds.com/v1`) — configured as primary, required key, `x-api-key` header auth.
2. **The Odds API** (`api.the-odds-api.com/v4`) — a "reference" provider under `providers/oddsapi/`, never wired into any route. Its directory name collided with the similarly-named **odds-api.io**, a different vendor documented in `.claude/CLAUDE.md`.
3. **Stake.com** leftovers — the original provider. Already removed from the data path, but its name was baked into the domain vocabulary (`stakeOdds`, `stake-checker`, `StakeAvailability`, `stakeAvailable`) and the package description.

Two latent defects rode along:

- **EV / Kelly / stake band were dead code.** `analyzeMarket(stakeOdds, fairProbability?)` was always called with a single argument (`src/index.ts`, `src/mcp-server.ts`), so `fairProbability` was never set. The advertised value math never ran; "analysis" was LLM verdict + implied probability only.
- **No `selection` field on `Market`.** The 1X2 match-result market could not be represented per outcome, blocking any real per-outcome analysis.

The user wanted a single clean odds source — **odds-api.io** (`api.odds-api.io/v3`) — so the app could list events and run real analysis.

## Decision

Adopt **odds-api.io** as the sole odds provider and fix the latent defects in the same pass:

- One provider module: `src/providers/odds-api-io/`. Delete `providers/stake/`, `providers/sportsgameodds/`, and `providers/oddsapi/`.
- Rename the Stake-derived vocabulary to provider-neutral names (`bookmakerOdds`, `bookmaker-checker`, `BookmakerAvailability`, `bookmakerAvailable`). See `docs/glossary.md`.
- **Consensus devig value model.** For each market, devig per bookmaker, average the fair probabilities across books (consensus true-probability estimate), and take the best price across books as `bookmakerOdds`. The route then calls `analyzeMarket(bookmakerOdds, fairProbability)` — finally populating EV, Kelly fraction, and stake band.
- Add `Market.selection` and `devigThreeOutcome` so 1X2 (3-way) markets analyze per outcome.
- Default bookmakers: **Stake** and **Bet365** (both verified present in `/bookmakers`), configurable via `BOOKMAKERS`.
- Supported sports: `football`, `basketball`, `baseball`, `tennis`, `american-football`. The boundary normalizes legacy slugs (`soccer`, `american_football`, `nfl`) to odds-api.io slugs.

## Alternatives considered

- **Single primary bookmaker, EV left dead.** Smallest diff, faithful 1:1 port. Rejected: leaves the headline value math unimplemented and the Stake-derived names lying.
- **odds-api.io `/value-bets` endpoint instead of manual math.** Offloads devig/EV to the API. Rejected: we lose local Kelly/stake-band output and depend on the vendor's definition of "value." Consensus devig keeps the math in-house and reuses the pure functions already written.
- **Keep SportsGameOdds as a fallback.** Rejected: two live providers double the maintenance and the rate-limit pressure. The user asked to remove the current endpoint.

## Consequences

- **Positive:** One provider, honest names, real EV/Kelly per outcome, configurable bookmaker set.
- **Free-tier constraint:** the smoke-tested key is on a **100 requests / ~2 minute** window (`x-ratelimit-limit: 100`), not the 5,000/hr paid limit. A 60-second in-memory odds cache (`providers/odds-api-io/`, keyed by event ID) is mandatory and dedupes the double `/odds` fetch inside one analysis request (checker + ingestor share it).
- **Asian-handicap / totals consensus is line-sensitive.** Books may quote different handicap lines. We resolve a canonical line (modal `hdp`, tie-break smallest `|hdp|`) and devig only the books carrying that exact line; books on other lines are excluded from that market's consensus. With two bookmakers this can degrade to a single-book devig for a given line.
- **Breaking API change:** the HTTP and MCP response field `stakeAvailable` is renamed `bookmakerAvailable`, and the MCP tool `check_stake_availability` is renamed `check_bookmaker_availability`. Any external consumer must update.
- **Config change:** `SPORTSGAMEODDS_API_KEY` removed; `ODDS_API_KEY` now required; `BOOKMAKERS` added (default `Stake,Bet365`).
