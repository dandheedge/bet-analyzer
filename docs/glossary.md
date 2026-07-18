# Glossary

Terms used in the codebase after the odds-api.io migration (ADR-0001). The left column is the legacy Stake.com / SportsGameOdds-era name; the right is the current name.

## Domain & fields

| Old term | Current term | Where |
|---|---|---|
| `stakeOdds` | `bookmakerOdds` | `Market.bookmakerOdds` (`src/domain/entities/index.ts`) |
| `StakeAvailability` | `BookmakerAvailability` | `src/domain/entities/index.ts` |
| `stakeAvailable` (response field) | `bookmakerAvailable` | `AnalysisResult` in `src/domain/entities/index.ts`; HTTP + MCP responses |
| `StakeFixture` / `StakeMarket` | _(removed — unused after rewrite)_ | — |
| `MarketType "spread"` | `"asian_handicap"` (odds-api.io "Spread" = AH) | `src/domain/entities/index.ts` |
| `MarketType` (no selection) | `Market.selection` added (`home`/`draw`/`away`/`over`/`under`/`yes`/`no`) | `src/domain/entities/index.ts` |
| `OddsSnapshot.provider = "sportsgameodds" \| "oddsapi"` | `"odds-api-io"` | `src/domain/entities/index.ts` |

## Modules

| Old path | Current path |
|---|---|
| `src/modules/stake-checker/` | `src/modules/bookmaker-checker/` |
| `src/providers/stake/` | _(removed)_ |
| `src/providers/sportsgameodds/` | `src/providers/odds-api-io/` |
| `src/providers/oddsapi/` (The Odds API, `the-odds-api.com`) | _(removed — name collided with odds-api.io)_ |

## Config

| Old var | Current var |
|---|---|
| `SPORTSGAMEODDS_API_KEY` (required) | _(removed)_ |
| `ODDS_API_KEY` (optional) | `ODDS_API_KEY` (required) |
| _(none)_ | `BOOKMAKERS` (default `Stake,Bet365`) |

## Sport slugs

The provider accepts both legacy and odds-api.io slugs at the boundary (`normalizeSportSlug` in `providers/odds-api-io/index.ts`):

| Legacy / internal | odds-api.io slug |
|---|---|
| `soccer` | `football` |
| `american_football`, `nfl` | `american-football` |
| `hockey` | `ice-hockey` |
| `mma` | `mixed-martial-arts` |

## MCP tools

| Old tool name | Current tool name |
|---|---|
| `check_stake_availability` | `check_bookmaker_availability` |

## Analysis concepts

- **Consensus devig** — for a market, devig each bookmaker's odds independently, then average the per-book fair probabilities. That average is the consensus true-probability estimate stored as `Market.fairProbability`. See ADR-0001.
- **Best price** — `Market.bookmakerOdds` is the highest decimal odds for that outcome across the configured bookmakers; `Market.bookmaker` names which book offers it.
- **EV / Kelly / stake band** — now computed live by `analyzeMarket(bookmakerOdds, fairProbability)`. Previously dead code (the second argument was never passed).
