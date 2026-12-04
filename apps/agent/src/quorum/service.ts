import { QuorumQuoteCache } from "./cache.js";
import { evaluatePriceQuorum } from "./engine.js";
import { type SourceFetcher, fetchPriceSources } from "./sources.js";
import type { QuorumEvaluation, SupportedPair } from "./types.js";

export type QuorumService = {
  getEvaluation(pair: SupportedPair, toleranceBps: number): Promise<QuorumEvaluation>;
};

export function createQuorumService(
  fetchSources: SourceFetcher = fetchPriceSources,
  cache = new QuorumQuoteCache(),
): QuorumService {
  return {
    getEvaluation: (pair, toleranceBps) =>
      cache.getOrCompute(`${pair}:${toleranceBps}`, async () => {
        const { samples, failedSources } = await fetchSources(pair);
        return evaluatePriceQuorum({ pair, samples, failedSources, tolerancePct: toleranceBps / 10_000 });
      }),
  };
}
