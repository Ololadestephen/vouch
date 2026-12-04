import type { HeadlineClassifier } from "../signal/classifiers/types.js";
import { type SignalService, createSignalService } from "../signal/service.js";
import type { ClassifierVote, FailedSignalSource } from "../signal/types.js";

export const SIGNAL_HEADLINE = {
  feed: "coindesk",
  title: "Hedera adoption grows",
  link: "https://c.test/1",
  publishedAt: null,
  headlineHash: "0xheadline",
};

export const signalVote = (
  classifier: string,
  stance: ClassifierVote["stance"],
  extra: Partial<ClassifierVote> = {},
): ClassifierVote => ({
  classifier,
  provider: classifier === "jev" ? "typesafe" : "nearai",
  model: classifier,
  stance,
  reason: "because",
  probability: null,
  usage: { inputTokens: 400, outputTokens: 20 },
  costUsd: 0.00002,
  costGroupId: `${classifier}:group`,
  evaluatedAt: "2026-12-04T10:00:00.000Z",
  ...extra,
});

export function defaultSignalResults(): ClassifierVote[] {
  return [
    signalVote("jev", "bullish", { probability: 0.9, probabilities: { bullish: 0.9, bearish: 0.05, neutral: 0.05 } }),
    signalVote("qwen", "bullish"),
    signalVote("glm", "neutral"),
  ];
}

export function createFixtureSignalService(
  results: (ClassifierVote | FailedSignalSource)[] = defaultSignalResults(),
): SignalService {
  const classifiers: HeadlineClassifier[] = results.map((result, i) => ({
    name: `classifier-${i}`,
    classify: async () => result,
  }));
  return createSignalService({
    classifiers,
    fetchFeeds: async () => ({ headlines: [SIGNAL_HEADLINE], feeds: [], failedFeeds: [] }),
  });
}
