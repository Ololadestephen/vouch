import { randomUUID } from "node:crypto";
import { z } from "zod";
import { STANCES, type ClassifierUsage } from "../types.js";
import { type ClassifierCostEvent, type HeadlineClassifier, failure, formatHeadlinesPrompt } from "./types.js";
import { parseJson } from "../../util/json.js";

export type ModelTokenRates = { inputPerMtok: number; outputPerMtok: number };

export const FALLBACK_RATES: Record<string, ModelTokenRates> = {
  "Qwen/Qwen3.8-27B": { inputPerMtok: 0.04, outputPerMtok: 1.35 },
  "z-ai/glm-5.3-flash": { inputPerMtok: 0.08, outputPerMtok: 0.5 },
  "deepseek-ai/DeepSeek-V4.1-Flash-1017": { inputPerMtok: 0.3, outputPerMtok: 1.2 },
};

const TOKENS_PER_MTOK = 1_000_000;
const CATALOG_TTL_MS = 3_600_000;
const CATALOG_RETRY_MS = 300_000;
const CATALOG_TIMEOUT_MS = 5000;
const REQUEST_TIMEOUT_MS = 45_000;
const MAX_TOKENS = 1000;
const DEFAULT_API_URL = "https://cloud-api.near.ai/v1";

const SYSTEM_PROMPT =
  'You classify crypto news headlines. Reply with strict JSON only: {"stance":"bullish"|"bearish"|"neutral","reason":"one short sentence"}. ' +
  "bullish = positive adoption, partnerships, price strength; bearish = negative regulation, exploits, sell-offs, outages; neutral = mixed or purely informational.";

const catalogSchema = z.object({
  data: z.array(z.object({ id: z.string(), pricing: z.object({ input: z.number(), output: z.number() }).optional() })),
});

const completionSchema = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }),
});

const answerSchema = z.object({ stance: z.enum(STANCES), reason: z.string() });

export function computeTokenCostUsd(usage: ClassifierUsage, rates: ModelTokenRates): number {
  return (
    (usage.inputTokens / TOKENS_PER_MTOK) * rates.inputPerMtok +
    (usage.outputTokens / TOKENS_PER_MTOK) * rates.outputPerMtok
  );
}

export type NearAiPricingCatalog = { getRates(model: string): Promise<ModelTokenRates> };

export function createNearAiPricingCatalog(
  apiUrl: string = DEFAULT_API_URL,
  fetchImpl: typeof fetch = fetch,
  now: () => number = Date.now,
): NearAiPricingCatalog {
  let live = new Map<string, ModelTokenRates>();
  let expiresAt = 0;

  async function refresh(): Promise<void> {
    try {
      const response = await fetchImpl(`${apiUrl}/models`, { signal: AbortSignal.timeout(CATALOG_TIMEOUT_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const { data } = catalogSchema.parse(await response.json());
      live = new Map(
        data.flatMap((model) =>
          model.pricing
            ? [[model.id, { inputPerMtok: model.pricing.input, outputPerMtok: model.pricing.output }] as const]
            : [],
        ),
      );
      expiresAt = now() + CATALOG_TTL_MS;
    } catch {
      expiresAt = now() + CATALOG_RETRY_MS;
    }
  }

  return {
    async getRates(model) {
      if (now() >= expiresAt) await refresh();
      const rates = live.get(model) ?? FALLBACK_RATES[model];
      if (!rates) throw new Error(`no pricing known for NEAR AI model ${model}`);
      return rates;
    },
  };
}

export type NearAiOptions = {
  name: string;
  model: string;
  apiKey?: string;
  apiUrl?: string;
  getRates: (model: string) => Promise<ModelTokenRates>;
  fetchImpl?: typeof fetch;
  onCost?: (cost: ClassifierCostEvent) => void;
};

function extractJson(content: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(content);
  return parseJson((fenced?.[1] ?? content).trim());
}

export function createNearAiClassifier(options: NearAiOptions): HeadlineClassifier {
  const fetchImpl = options.fetchImpl ?? fetch;
  const apiUrl = options.apiUrl ?? DEFAULT_API_URL;

  return {
    name: options.name,
    async classify({ asset, headlines }) {
      if (!options.apiKey) return failure(options.name, "NEARAI_API_KEY not configured");
      try {
        const rates = await options.getRates(options.model);
        const response = await fetchImpl(`${apiUrl}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${options.apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: options.model,
            temperature: 0,
            max_tokens: MAX_TOKENS,
            chat_template_kwargs: { enable_thinking: false },
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: formatHeadlinesPrompt(asset, headlines) },
            ],
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const completion = completionSchema.parse(await response.json());
        const evaluatedAt = new Date().toISOString();
        const usage = {
          inputTokens: completion.usage.prompt_tokens,
          outputTokens: completion.usage.completion_tokens,
        };
        const costUsd = computeTokenCostUsd(usage, rates);
        const costGroupId = `nearai:${randomUUID()}`;
        options.onCost?.({
          costGroupId,
          provider: "nearai",
          category: "nearai_classify",
          counterparty: "cloud-api.near.ai",
          model: options.model,
          asset,
          usage,
          costUsd,
          timestamp: evaluatedAt,
        });
        const answer = answerSchema.parse(extractJson(completion.choices[0]?.message.content ?? ""));
        return {
          classifier: options.name,
          provider: "nearai",
          model: options.model,
          stance: answer.stance,
          reason: answer.reason,
          probability: null,
          usage,
          costUsd,
          costGroupId,
          evaluatedAt,
        };
      } catch (error) {
        return failure(options.name, error);
      }
    },
  };
}
