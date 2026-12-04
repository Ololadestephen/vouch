import { randomUUID } from "node:crypto";
import { z } from "zod";
import { STANCES, type SignalStance } from "../types.js";
import { type ClassifierCostEvent, type HeadlineClassifier, failure, formatHeadlinesPrompt } from "./types.js";

export const JEV_INPUT_USD_PER_MTOK = 0.042;

const NAME = "typesafe-jev";
const REQUEST_TIMEOUT_MS = 15_000;
const TOKENS_PER_MTOK = 1_000_000;

const responseSchema = z.object({
  model: z.string(),
  answers: z.object({
    stance: z.object({
      choice: z.enum(STANCES),
      confidence: z.number(),
      probabilities: z.record(z.string(), z.number()).optional(),
    }),
  }),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }),
});

export function computeJevCostUsd(inputTokens: number): number {
  return (inputTokens / TOKENS_PER_MTOK) * JEV_INPUT_USD_PER_MTOK;
}

export type JevOptions = {
  apiKey?: string;
  apiUrl?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  onCost?: (cost: ClassifierCostEvent) => void;
};

const QUESTIONS = {
  stance: {
    type: "choice",
    instructions: "Classify the overall market sentiment of these headlines for the specified crypto asset.",
    criteria: {
      bullish: "Headlines indicate positive adoption, partnerships, price strength, or favorable momentum",
      bearish:
        "Headlines indicate negative regulatory action, exploits, sell-offs, outages, or deteriorating sentiment",
      neutral: "Headlines are mixed, purely informational, or show no clear directional bias",
    },
  },
};

export function createJevClassifier(options: JevOptions): HeadlineClassifier {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiUrl = options.apiUrl ?? "https://api.typesafe.ai";
  const model = options.model ?? "jev-latest";

  return {
    name: NAME,
    async classify({ asset, headlines }) {
      if (!options.apiKey) return failure(NAME, "TYPESAFE_API_KEY not configured");
      try {
        const response = await fetchImpl(`${apiUrl}/v1/systemone`, {
          method: "POST",
          headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({ model, state: formatHeadlinesPrompt(asset, headlines), questions: QUESTIONS }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const parsed = responseSchema.parse(await response.json());
        const { choice, confidence, probabilities } = parsed.answers.stance;
        const evaluatedAt = new Date().toISOString();
        const usage = { inputTokens: parsed.usage.input_tokens, outputTokens: parsed.usage.output_tokens };
        const costUsd = computeJevCostUsd(usage.inputTokens);
        const costGroupId = `jev:${randomUUID()}`;
        options.onCost?.({
          costGroupId,
          provider: "typesafe",
          category: "jev_classify",
          counterparty: "api.typesafe.ai",
          model: parsed.model,
          asset,
          usage,
          costUsd,
          timestamp: evaluatedAt,
        });
        const stanceProbabilities = Object.fromEntries(
          STANCES.filter((stance) => probabilities?.[stance] !== undefined).map((stance) => [
            stance,
            probabilities?.[stance],
          ]),
        ) as Partial<Record<SignalStance, number>>;
        const probability = probabilities?.[choice] ?? confidence;
        return {
          classifier: NAME,
          provider: "typesafe",
          model: parsed.model,
          stance: choice,
          reason: `TypeSafe Jev (${parsed.model}): ${choice} (p=${probability.toFixed(2)})`,
          probability,
          probabilities: stanceProbabilities,
          usage,
          costUsd,
          costGroupId,
          evaluatedAt,
        };
      } catch (error) {
        return failure(NAME, error);
      }
    },
  };
}
