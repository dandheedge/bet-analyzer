import { object, string, optional, number, pipe, minLength, enum_ } from "valibot";

export const ConfigSchema = object({
  PORT: pipe(string(), minLength(1)),
  DEEPSEEK_API_KEY: pipe(string(), minLength(1)),
  DEEPSEEK_BASE_URL: optional(string(), "https://api.deepseek.com"),
  DEEPSEEK_MODEL: optional(string(), "deepseek-chat"),
  ODDS_API_KEY: pipe(string(), minLength(1)),
  BOOKMAKERS: optional(string(), "Stake,Bet365"),
  DB_PATH: optional(string(), "data/bet-analyzer.db"),
  LOG_LEVEL: optional(enum_({ debug: "debug", info: "info", warn: "warn", error: "error" }), "info"),
});

export type Config = {
  PORT: string;
  DEEPSEEK_API_KEY: string;
  DEEPSEEK_BASE_URL: string;
  DEEPSEEK_MODEL: string;
  ODDS_API_KEY: string;
  BOOKMAKERS: string;
  DB_PATH: string;
  LOG_LEVEL: "debug" | "info" | "warn" | "error";
};

export function loadConfig(): Config {
  return {
    PORT: process.env.PORT || "3000",
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY || "",
    DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
    DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL || "deepseek-chat",
    ODDS_API_KEY: process.env.ODDS_API_KEY || "",
    BOOKMAKERS: process.env.BOOKMAKERS || "Stake,Bet365",
    DB_PATH: process.env.DB_PATH || "data/bet-analyzer.db",
    LOG_LEVEL: (process.env.LOG_LEVEL as Config["LOG_LEVEL"]) || "info",
  };
}

export function validateConfig(config: Config): string[] {
  const errors: string[] = [];
  if (!config.DEEPSEEK_API_KEY) errors.push("DEEPSEEK_API_KEY is required");
  if (!config.ODDS_API_KEY) errors.push("ODDS_API_KEY is required");
  return errors;
}

/** Parse BOOKMAKERS config into a trimmed, de-duplicated bookmaker name list. */
export function bookmakerList(config: Config): string[] {
  return [...new Set(
    config.BOOKMAKERS.split(",").map((b) => b.trim()).filter(Boolean),
  )];
}
