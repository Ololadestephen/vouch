import { describe, expect, it, vi } from "vitest";
import { InsufficientClassifiersError } from "../engine.js";
import { createSignalService } from "../service.js";
import type { ClassifierVote, FailedSignalSource, SignalHeadline } from "../types.js";
import { computeJevCostUsd, createJevClassifier } from "./jev.js";
import {
  computeTokenCostUsd,
  createNearAiClassifier,
  createNearAiPricingCatalog,
} from "./nearai.js";
import type { ClassifierCostEvent, HeadlineClassifier } from "./types.js";

const headlines: SignalHeadline[] = [
  { feed: "coindesk", title: "Hedera adoption grows", link: "https://c.test/1", publishedAt: null, headlineHash: "0x1" },
  { feed: "cointelegraph", title: "HBAR rallies", link: "https://t.test/1", publishedAt: null, headlineHash: "0x2" },
];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("Jev classifier", () => {
  const answer = {
    model: "jev-2026-12",
    answers: { stance: { choice: "bullish", confidence: 0.8, probabilities: { bullish: 0.91, bearish: 0.03, neutral: 0.06, other: 0.1 } } },
    usage: { input_tokens: 428, output_tokens: 0 },
  };

  it("sends the systemone request and returns the vote with exact cost", async () => {
    const fetchImpl = vi.fn(async () => json(answer));
    const costs: ClassifierCostEvent[] = [];
    const jev = createJevClassifier({ apiKey: "k", fetchImpl: fetchImpl as unknown as typeof fetch, onCost: (c) => costs.push(c) });
    const vote = (await jev.classify({ asset: "HBAR", headlines })) as ClassifierVote;

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.typesafe.ai/v1/systemone");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("jev-latest");
    expect(body.state).toBe("Asset: HBAR\nHeadlines:\n1. [coindesk] Hedera adoption grows\n2. [cointelegraph] HBAR rallies");
    expect(body.questions.stance).toMatchObject({ type: "choice", criteria: expect.objectContaining({ bullish: expect.any(String) }) });

    expect(vote).toMatchObject({
      provider: "typesafe",
      stance: "bullish",
      probability: 0.91,
      probabilities: { bullish: 0.91, bearish: 0.03, neutral: 0.06 },
      usage: { inputTokens: 428, outputTokens: 0 },
    });
    expect(vote.costUsd).toBeCloseTo(0.000017976, 12);
    expect(computeJevCostUsd(428)).toBeCloseTo(0.000017976, 12);
    expect(costs).toHaveLength(1);
    expect(costs[0]).toMatchObject({ provider: "typesafe", category: "jev_classify", counterparty: "api.typesafe.ai", costUsd: vote.costUsd });
    expect(costs[0]?.costGroupId).toBe(vote.costGroupId);
    expect(vote.costGroupId).toMatch(/^jev:/);
  });

  it("falls back to confidence when no probabilities are given", async () => {
    const body = { ...answer, answers: { stance: { choice: "neutral", confidence: 0.55 } } };
    const jev = createJevClassifier({ apiKey: "k", fetchImpl: (async () => json(body)) as typeof fetch });
    expect(await jev.classify({ asset: "BTC", headlines })).toMatchObject({ stance: "neutral", probability: 0.55 });
  });

  it("fails cleanly without a key, on HTTP errors and on malformed bodies", async () => {
    const noKey = await createJevClassifier({}).classify({ asset: "HBAR", headlines });
    expect(noKey).toMatchObject({ source: "typesafe-jev", error: "TYPESAFE_API_KEY not configured" });
    for (const status of [401, 500]) {
      const failed = (await createJevClassifier({ apiKey: "k", fetchImpl: (async () => json({}, status)) as typeof fetch }).classify({ asset: "HBAR", headlines })) as FailedSignalSource;
      expect(failed.error).toBe(`HTTP ${status}`);
    }
    const malformed = await createJevClassifier({ apiKey: "k", fetchImpl: (async () => json({ nope: true })) as typeof fetch }).classify({ asset: "HBAR", headlines });
    expect(malformed).toHaveProperty("error");
  });
});

const completion = (content: string | null, usage = { prompt_tokens: 1000, completion_tokens: 50 }) => ({
  choices: [{ message: { content } }],
  usage,
});

const qwenRates = { inputPerMtok: 0.04, outputPerMtok: 1.35 };

describe("NEAR AI classifier", () => {
  function setup(content: string | null) {
    const fetchImpl = vi.fn(async () => json(completion(content)));
    const costs: ClassifierCostEvent[] = [];
    const classifier = createNearAiClassifier({
      name: "nearai-qwen",
      model: "Qwen/Qwen3.8-27B",
      apiKey: "k",
      getRates: async () => qwenRates,
      fetchImpl: fetchImpl as unknown as typeof fetch,
      onCost: (c) => costs.push(c),
    });
    return { fetchImpl, costs, classifier };
  }

  it("sends an OpenAI-compatible request and handles fenced JSON with real cost", async () => {
    const { fetchImpl, costs, classifier } = setup('```json\n{"stance":"bearish","reason":"Outage reported."}\n```');
    const vote = (await classifier.classify({ asset: "HBAR", headlines })) as ClassifierVote;
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://cloud-api.near.ai/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer k");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: "Qwen/Qwen3.8-27B", temperature: 0, max_tokens: 1000, chat_template_kwargs: { enable_thinking: false }, response_format: { type: "json_object" } });
    expect(body.messages.map((m: { role: string }) => m.role)).toEqual(["system", "user"]);
    expect(body.messages[1].content).toContain("[coindesk] Hedera adoption grows");

    expect(vote).toMatchObject({ provider: "nearai", stance: "bearish", reason: "Outage reported.", probability: null });
    const expectedCost = (1000 / 1e6) * 0.04 + (50 / 1e6) * 1.35;
    expect(vote.costUsd).toBeCloseTo(expectedCost, 12);
    expect(computeTokenCostUsd({ inputTokens: 1000, outputTokens: 50 }, qwenRates)).toBeCloseTo(expectedCost, 12);
    expect(costs).toHaveLength(1);
    expect(costs[0]).toMatchObject({ provider: "nearai", category: "nearai_classify", counterparty: "cloud-api.near.ai", model: "Qwen/Qwen3.8-27B" });
    expect(vote.costGroupId).toMatch(/^nearai:/);
  });

  it("accepts plain JSON content", async () => {
    const { classifier } = setup('{"stance":"neutral","reason":"Mixed."}');
    expect(await classifier.classify({ asset: "BTC", headlines })).toMatchObject({ stance: "neutral" });
  });

  it("still logs the cost when the model returns invalid JSON", async () => {
    for (const content of ["I think it is bullish", '{"stance":"moon","reason":"x"}', null]) {
      const { costs, classifier } = setup(content);
      expect(await classifier.classify({ asset: "HBAR", headlines })).toHaveProperty("error");
      expect(costs).toHaveLength(1);
    }
  });

  it("fails without a key and on HTTP errors, without charging", async () => {
    const noKey = await createNearAiClassifier({ name: "nearai-glm", model: "m", getRates: async () => qwenRates }).classify({ asset: "HBAR", headlines });
    expect(noKey).toMatchObject({ source: "nearai-glm", error: "NEARAI_API_KEY not configured" });
    const costs: ClassifierCostEvent[] = [];
    const failed = await createNearAiClassifier({
      name: "n",
      model: "m",
      apiKey: "k",
      getRates: async () => qwenRates,
      fetchImpl: (async () => json({}, 500)) as typeof fetch,
      onCost: (c) => costs.push(c),
    }).classify({ asset: "HBAR", headlines });
    expect(failed).toMatchObject({ error: "HTTP 500" });
    expect(costs).toHaveLength(0);
  });
});

describe("NEAR AI pricing catalog", () => {
  const catalog = { object: "list", data: [{ id: "Qwen/Qwen3.8-27B", pricing: { input: 0.05, output: 1.5, prompt: "0.00000005" } }, { id: "no-pricing" }] };

  it("uses live catalog rates and refreshes hourly", async () => {
    let clock = 0;
    const fetchImpl = vi.fn(async () => json(catalog));
    const pricing = createNearAiPricingCatalog("https://near.test/v1", fetchImpl as unknown as typeof fetch, () => clock);
    expect(await pricing.getRates("Qwen/Qwen3.8-27B")).toEqual({ inputPerMtok: 0.05, outputPerMtok: 1.5 });
    clock += 3_599_000;
    await pricing.getRates("Qwen/Qwen3.8-27B");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect((fetchImpl.mock.calls[0] as unknown as string[])[0]).toBe("https://near.test/v1/models");
    clock += 2000;
    await pricing.getRates("Qwen/Qwen3.8-27B");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("falls back to the built-in verified rates when the catalog fails", async () => {
    const pricing = createNearAiPricingCatalog("https://near.test/v1", (async () => json({}, 503)) as typeof fetch);
    expect(await pricing.getRates("z-ai/glm-5.3-flash")).toEqual({ inputPerMtok: 0.08, outputPerMtok: 0.5 });
    await expect(pricing.getRates("unknown/model")).rejects.toThrow(/no pricing/);
  });
});

describe("createSignalService", () => {
  const vote = (classifier: string, stance: ClassifierVote["stance"], extra: Partial<ClassifierVote> = {}): ClassifierVote => ({
    classifier,
    provider: classifier === "jev" ? "typesafe" : "nearai",
    model: classifier,
    stance,
    reason: "r",
    probability: null,
    usage: { inputTokens: 1, outputTokens: 1 },
    costUsd: 0,
    evaluatedAt: "t",
    ...extra,
  });
  const classifier = (name: string, result: ClassifierVote | FailedSignalSource) => {
    const classify = vi.fn(async () => result);
    return { name, classify } satisfies HeadlineClassifier;
  };
  const fetchFeeds = () =>
    vi.fn(async () => ({ headlines, feeds: [], failedFeeds: [] })) as unknown as typeof import("./../feeds.js").fetchHeadlineFeeds;

  function setup(results: (ClassifierVote | FailedSignalSource)[]) {
    const classifiers = results.map((result, i) => classifier(`c${i}`, result));
    let clock = 0;
    const feeds = fetchFeeds();
    const service = createSignalService({ classifiers, fetchFeeds: feeds, now: () => clock });
    return { classifiers, feeds, service, advance: (ms: number) => (clock += ms) };
  }

  it("runs all classifiers and returns the 2-of-3 quorum with Jev's confidence", async () => {
    const { classifiers, service } = setup([
      vote("jev", "bullish", { probability: 0.88 }),
      vote("qwen", "bullish"),
      vote("glm", "neutral"),
    ]);
    const evaluation = await service.getEvaluation("HBAR");
    expect(evaluation).toMatchObject({ status: "AGREED", stance: "bullish", confidence: 0.88, confidenceSource: "jev", totalVotes: 3 });
    expect(classifiers.every((c) => c.classify.mock.calls.length === 1)).toBe(true);
  });

  it("records failed classifiers and still reaches quorum with two votes", async () => {
    const { service } = setup([
      { source: "typesafe-jev", error: "HTTP 500", fetchedAt: "t" },
      vote("qwen", "bearish"),
      vote("glm", "bearish"),
    ]);
    const evaluation = await service.getEvaluation("BTC");
    expect(evaluation).toMatchObject({ status: "AGREED", confidenceSource: "vote_ratio", confidence: 1 });
    expect(evaluation.failedClassifiers).toHaveLength(1);
  });

  it("caches for 30 seconds, sequentially and concurrently", async () => {
    const { classifiers, feeds, service, advance } = setup([vote("a", "bullish"), vote("b", "bullish")]);
    const [first, second] = await Promise.all([service.getEvaluation("HBAR"), service.getEvaluation("HBAR")]);
    expect(second).toBe(first);
    advance(29_000);
    expect(await service.getEvaluation("HBAR")).toBe(first);
    expect(classifiers[0]?.classify).toHaveBeenCalledTimes(1);
    expect(feeds).toHaveBeenCalledTimes(1);
    await service.getEvaluation("BTC");
    expect(feeds).toHaveBeenCalledTimes(2);
    advance(2000);
    await service.getEvaluation("HBAR");
    expect(classifiers[0]?.classify).toHaveBeenCalledTimes(3);
  });

  it("does not cache failures", async () => {
    const { classifiers, service } = setup([{ source: "a", error: "down", fetchedAt: "t" }, vote("b", "bullish")]);
    await expect(service.getEvaluation("HBAR")).rejects.toThrow(InsufficientClassifiersError);
    await expect(service.getEvaluation("HBAR")).rejects.toThrow(InsufficientClassifiersError);
    expect(classifiers[0]?.classify).toHaveBeenCalledTimes(2);
  });
});
