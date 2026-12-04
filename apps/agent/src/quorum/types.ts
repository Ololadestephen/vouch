export const SUPPORTED_PAIRS = ["HBAR-USDC", "BTC-USD"] as const;

export type SupportedPair = (typeof SUPPORTED_PAIRS)[number];

export type QuorumStatus = "AGREED" | "DISPUTED";

export type RawPriceSample = {
  source: string;
  value: number;
  fetchedAt: string;
  sourceHash: string;
  costGroupId?: string;
};

export type EvaluatedSource = RawPriceSample & { deviationPct: number; outlier: boolean };

export type FailedSource = { source: string; error: string; fetchedAt: string };

export type QuorumEvaluation = {
  pair: SupportedPair;
  price: number;
  status: QuorumStatus;
  spreadPct: number;
  tolerancePct: number;
  minSources: number;
  inToleranceCount: number;
  sources: EvaluatedSource[];
  failedSources: FailedSource[];
  evaluatedAt: string;
};

export function parsePair(raw: string | null | undefined): SupportedPair | null {
  const pair = raw ?? "HBAR-USDC";
  return (SUPPORTED_PAIRS as readonly string[]).includes(pair) ? (pair as SupportedPair) : null;
}
