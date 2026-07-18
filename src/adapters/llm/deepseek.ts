import type { LLMAnalysis, ValueVerdict, ConfidenceLevel } from "../../domain/entities/index.ts";
import type { Config } from "../../config/index.ts";

interface LLMPromptContext {
  homeTeam: string;
  awayTeam: string;
  league: string;
  sport: string;
  kickoff: string;
  marketType: string;
  bookmakerOdds: number;
  impliedProbability: number;
  fairProbability?: number;
  ev?: number;
}

interface LLMResponse {
  estimatedTrueProbability: number;
  valueVerdict: ValueVerdict;
  reasoningSummary: string;
  confidenceLevel: ConfidenceLevel;
  riskFlags: string[];
}

function buildPrompt(ctx: LLMPromptContext): string {
  return `You are a betting analysis assistant. Given the following fixture and market data, estimate the true probability of the outcome and provide a qualitative assessment.

Fixture: ${ctx.homeTeam} vs ${ctx.awayTeam}
League: ${ctx.league}
Sport: ${ctx.sport}
Kickoff: ${ctx.kickoff}
Market: ${ctx.marketType}
Bookmaker Odds: ${ctx.bookmakerOdds}
Implied Probability: ${(ctx.impliedProbability * 100).toFixed(1)}%
${ctx.fairProbability !== undefined ? `Reference Fair Probability: ${(ctx.fairProbability * 100).toFixed(1)}%` : ""}
${ctx.ev !== undefined ? `Expected Value: ${(ctx.ev * 100).toFixed(2)}%` : ""}

Return your analysis as JSON with these exact fields:
{
  "estimatedTrueProbability": <number 0-1>,
  "valueVerdict": "good_bet" | "marginal" | "avoid",
  "reasoningSummary": "<max 3 sentences>",
  "confidenceLevel": "high" | "medium" | "low",
  "riskFlags": ["<string>", ...]
}

Rules:
- Do not invent facts. Base your estimate only on the context provided.
- The quantitative math (EV, implied prob) is authoritative — your role is qualitative reasoning.
- Keep reasoningSummary concise (max 3 sentences).
- If estimatedTrueProbability is above the implied probability, the bet has positive expected value.
- Flag real risks (e.g., friendly match, key player absent, narrow EV margin).`;
}

export async function analyzeWithLLM(
  ctx: LLMPromptContext,
  config: Config,
): Promise<LLMAnalysis> {
  const prompt = buildPrompt(ctx);

  const response = await fetch(`${config.DEEPSEEK_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: config.DEEPSEEK_MODEL,
      messages: [
        {
          role: "system",
          content: "You are a betting analysis assistant. Return only valid JSON.",
        },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`LLM API error (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("LLM returned empty response");

  const parsed: LLMResponse = JSON.parse(content);

  // Validate
  if (
    typeof parsed.estimatedTrueProbability !== "number" ||
    parsed.estimatedTrueProbability < 0 ||
    parsed.estimatedTrueProbability > 1
  ) {
    throw new Error("LLM returned invalid estimatedTrueProbability");
  }

  if (!["good_bet", "marginal", "avoid"].includes(parsed.valueVerdict)) {
    throw new Error("LLM returned invalid valueVerdict");
  }

  return {
    estimatedTrueProbability: parsed.estimatedTrueProbability,
    valueVerdict: parsed.valueVerdict,
    reasoningSummary: parsed.reasoningSummary || "No reasoning provided.",
    confidenceLevel: parsed.confidenceLevel || "low",
    riskFlags: Array.isArray(parsed.riskFlags) ? parsed.riskFlags : [],
  };
}
