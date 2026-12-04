import type { EvaluatedSource, FailedSource, QuorumEvaluation, RawPriceSample, SupportedPair } from "./types.js";

export const DEFAULT_TOLERANCE_PCT = 0.005;
export const DEFAULT_MIN_SOURCES = 3;
const MIN_AGREEING_SOURCES = 2;

export class InsufficientSourcesError extends Error {}

export function computeMedian(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? Number.NaN;
  if (sorted.length % 2 === 1) return upper;
  return ((sorted[middle - 1] ?? Number.NaN) + upper) / 2;
}

export type EvaluateInput = {
  pair: SupportedPair;
  samples: RawPriceSample[];
  failedSources?: FailedSource[];
  tolerancePct?: number;
  minSources?: number;
  evaluatedAt?: string;
};

export function evaluatePriceQuorum(input: EvaluateInput): QuorumEvaluation {
  const tolerancePct = input.tolerancePct ?? DEFAULT_TOLERANCE_PCT;
  const minSources = input.minSources ?? DEFAULT_MIN_SOURCES;
  const samples = input.samples.filter((sample) => sample.value > 0 && Number.isFinite(sample.value));
  if (samples.length === 0) {
    throw new InsufficientSourcesError("No valid price samples available");
  }

  const values = samples.map((sample) => sample.value);
  const median = computeMedian(values);
  const sources: EvaluatedSource[] = samples.map((sample) => {
    const deviationPct = Math.abs(sample.value - median) / median;
    return { ...sample, deviationPct, outlier: deviationPct > tolerancePct };
  });
  const inToleranceCount = sources.filter((source) => !source.outlier).length;
  const spreadPct = values.length >= 2 ? (Math.max(...values) - Math.min(...values)) / median : 0;

  return {
    pair: input.pair,
    price: median,
    status: sources.length >= minSources && inToleranceCount >= MIN_AGREEING_SOURCES ? "AGREED" : "DISPUTED",
    spreadPct,
    tolerancePct,
    minSources,
    inToleranceCount,
    sources,
    failedSources: input.failedSources ?? [],
    evaluatedAt: input.evaluatedAt ?? new Date().toISOString(),
  };
}
