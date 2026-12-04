export const SUPPORTED_SIGNAL_ASSETS = ["HBAR", "BTC"] as const;

export type SupportedSignalAsset = (typeof SUPPORTED_SIGNAL_ASSETS)[number];

export const STANCES = ["bullish", "bearish", "neutral"] as const;

export type SignalStance = (typeof STANCES)[number];

export type SignalHeadline = {
  feed: string;
  title: string;
  link: string;
  publishedAt: string | null;
  headlineHash: string;
};

export type HeadlineFeedResult = {
  feed: string;
  url: string;
  fetchedAt: string;
  sourceHash: string;
  itemCount: number;
};

export type FailedSignalSource = { source: string; error: string; fetchedAt: string };

export type ClassifierUsage = { inputTokens: number; outputTokens: number };

export type ClassifierVote = {
  classifier: string;
  provider: "typesafe" | "nearai";
  model: string;
  stance: SignalStance;
  reason: string;
  probability: number | null;
  probabilities?: Partial<Record<SignalStance, number>>;
  usage: ClassifierUsage;
  costUsd: number;
  costGroupId?: string;
  evaluatedAt: string;
};

export type SignalEvaluation = {
  asset: SupportedSignalAsset;
  stance: SignalStance;
  status: "AGREED" | "DISPUTED";
  confidence: number;
  confidenceSource: "jev" | "vote_ratio";
  agreementCount: number;
  totalVotes: number;
  headlines: SignalHeadline[];
  feeds: HeadlineFeedResult[];
  failedFeeds: FailedSignalSource[];
  votes: ClassifierVote[];
  failedClassifiers: FailedSignalSource[];
  evaluatedAt: string;
};

export function parseSignalAsset(raw: string | null | undefined): SupportedSignalAsset | null {
  const asset = raw ?? "HBAR";
  return (SUPPORTED_SIGNAL_ASSETS as readonly string[]).includes(asset) ? (asset as SupportedSignalAsset) : null;
}
