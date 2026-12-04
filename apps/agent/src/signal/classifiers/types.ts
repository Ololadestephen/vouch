import type {
  ClassifierUsage,
  ClassifierVote,
  FailedSignalSource,
  SignalHeadline,
  SupportedSignalAsset,
} from "../types.js";

export type HeadlineClassifier = {
  readonly name: string;
  classify(input: {
    asset: SupportedSignalAsset;
    headlines: SignalHeadline[];
  }): Promise<ClassifierVote | FailedSignalSource>;
};

export type ClassifierCostEvent = {
  costGroupId: string;
  provider: "typesafe" | "nearai";
  category: "jev_classify" | "nearai_classify";
  counterparty: string;
  model: string;
  asset: SupportedSignalAsset;
  usage: ClassifierUsage;
  costUsd: number;
  timestamp: string;
};

export function formatHeadlinesPrompt(asset: SupportedSignalAsset, headlines: SignalHeadline[]): string {
  const lines = headlines.map((headline, index) => `${index + 1}. [${headline.feed}] ${headline.title}`);
  return `Asset: ${asset}\nHeadlines:\n${lines.join("\n")}`;
}

export function failure(source: string, error: unknown): FailedSignalSource {
  return {
    source,
    error: error instanceof Error ? error.message : String(error),
    fetchedAt: new Date().toISOString(),
  };
}
