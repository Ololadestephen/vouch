import { describe, expect, it } from "vitest";
import { InsufficientClassifiersError, InsufficientHeadlinesError, evaluateSignalQuorum } from "./engine.js";
import { type ClassifierVote, type SignalStance, parseSignalAsset } from "./types.js";

const headline = {
  feed: "coindesk",
  title: "Hedera news",
  link: "https://c.test/1",
  publishedAt: null,
  headlineHash: "0xabc",
};

const vote = (
  classifier: string,
  stance: SignalStance,
  extra: Partial<ClassifierVote> = {},
): ClassifierVote => ({
  classifier,
  provider: classifier === "jev" ? "typesafe" : "nearai",
  model: classifier,
  stance,
  reason: "because",
  probability: null,
  usage: { inputTokens: 100, outputTokens: 10 },
  costUsd: 0,
  evaluatedAt: "2026-12-04T10:00:00.000Z",
  ...extra,
});

const evaluate = (votes: ClassifierVote[], headlines = [headline]) =>
  evaluateSignalQuorum({ asset: "HBAR", headlines, feeds: [], votes });

const jev = (stance: SignalStance, probability: number, probabilities?: ClassifierVote["probabilities"]) =>
  vote("jev", stance, { probability, probabilities });

describe("evaluateSignalQuorum", () => {
  it("agrees on a unanimous vote and uses Jev's probability", () => {
    const result = evaluate([jev("bullish", 0.91), vote("qwen", "bullish"), vote("glm", "bullish")]);
    expect(result).toMatchObject({
      status: "AGREED",
      stance: "bullish",
      agreementCount: 3,
      totalVotes: 3,
      confidence: 0.91,
      confidenceSource: "jev",
    });
  });

  it("agrees on a 2-of-3 majority that includes Jev", () => {
    const result = evaluate([jev("bullish", 0.8), vote("qwen", "bullish"), vote("glm", "neutral")]);
    expect(result).toMatchObject({ status: "AGREED", stance: "bullish", agreementCount: 2, confidence: 0.8 });
  });

  it("uses Jev's probability for the majority stance when Jev dissents", () => {
    const result = evaluate([
      jev("bearish", 0.7, { bearish: 0.7, bullish: 0.2, neutral: 0.1 }),
      vote("qwen", "bullish"),
      vote("glm", "bullish"),
    ]);
    expect(result).toMatchObject({ status: "AGREED", stance: "bullish", confidence: 0.2, confidenceSource: "jev" });
  });

  it("is disputed and neutral on a three-way split", () => {
    const result = evaluate([jev("bullish", 0.6), vote("qwen", "bearish"), vote("glm", "neutral")]);
    expect(result).toMatchObject({ status: "DISPUTED", stance: "neutral", agreementCount: 1, totalVotes: 3 });
  });

  it("is disputed with two disagreeing votes", () => {
    const result = evaluate([vote("qwen", "bullish"), vote("glm", "bearish")]);
    expect(result).toMatchObject({ status: "DISPUTED", stance: "neutral", agreementCount: 1 });
  });

  it("falls back to the vote ratio when Jev is missing", () => {
    const result = evaluate([vote("qwen", "bearish"), vote("glm", "bearish")]);
    expect(result).toMatchObject({ status: "AGREED", stance: "bearish", confidence: 1, confidenceSource: "vote_ratio" });
    const partial = evaluate([vote("qwen", "bearish"), vote("glm", "bearish"), vote("x", "neutral")]);
    expect(partial.confidence).toBeCloseTo(2 / 3);
  });

  it("clamps Jev's probability to the unit interval", () => {
    expect(evaluate([jev("bullish", 1.4), vote("qwen", "bullish")]).confidence).toBe(1);
  });

  it("requires headlines and at least two votes", () => {
    expect(() => evaluate([vote("qwen", "bullish")])).toThrow(InsufficientClassifiersError);
    expect(() => evaluate([])).toThrow(InsufficientClassifiersError);
    expect(() => evaluate([vote("a", "bullish"), vote("b", "bullish")], [])).toThrow(InsufficientHeadlinesError);
  });
});

describe("parseSignalAsset", () => {
  it("accepts supported assets, defaults to HBAR and rejects the rest", () => {
    expect(parseSignalAsset("HBAR")).toBe("HBAR");
    expect(parseSignalAsset("BTC")).toBe("BTC");
    expect(parseSignalAsset(null)).toBe("HBAR");
    expect(parseSignalAsset(undefined)).toBe("HBAR");
    expect(parseSignalAsset("ETH")).toBeNull();
    expect(parseSignalAsset("SOL")).toBeNull();
    expect(parseSignalAsset("hbar")).toBeNull();
  });
});
