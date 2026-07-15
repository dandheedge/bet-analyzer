# Bet Analyzer

Conversational betting assistant for Stake.com — accessed through Hermes Agent on Telegram.

```
Telegram → Hermes Agent → Bet Analyzer (Bun + Hono) → Stake API / DeepSeek / SQLite
```

## Quick Start

```bash
cp .env.example .env
# Edit .env with your API keys
bun install
bun run src/index.ts
```

## API Keys Needed

- **DEEPSEEK_API_KEY** — LLM analysis (or any OpenAI-compatible provider)
- **SPORTSGAMEODDS_API_KEY** — Primary odds data (https://sportsgameodds.com) — falls back to mock data
- **ODDS_API_KEY** — Secondary/reference odds via The Odds API (optional)

## Tool Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/tools/fixture/resolve` | Resolve natural language query to fixture |
| GET | `/tools/fixture/:id/stake-check` | Check Stake availability |
| GET | `/tools/fixture/:id/odds` | Get normalized odds |
| GET | `/tools/fixture/:id/analysis` | Full analysis (math + LLM) |
| GET | `/tools/alternatives` | Find alternative fixtures |
| GET | `/tools/fixture/:id/summary` | Compact summary |
| GET | `/health` | Server health |

## Architecture

```
src/
  config/          Environment configuration
  domain/
    entities/      Type definitions
    math/          Deterministic betting math (EV, Kelly, devig)
  providers/
    sportsgameodds/  Primary odds provider (with mock fallback)
    oddsapi/         The Odds API provider (optional secondary)
  modules/
    fixture-resolver/   Natural language → structured fixture
    stake-checker/      Odds availability check
    odds-ingestor/      Odds fetching + normalization
    alternative-finder/ Alternative fixture discovery
  adapters/
    llm/deepseek.ts   LLM analysis via DeepSeek
  index.ts         Hono server entry point
```
