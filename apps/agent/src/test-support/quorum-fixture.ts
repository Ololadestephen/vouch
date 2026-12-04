import { evaluatePriceQuorum } from "../quorum/engine.js";
import type { QuorumService } from "../quorum/service.js";
import type { RawPriceSample, SupportedPair } from "../quorum/types.js";

export const ORACLE_GROUP = "oracle7:0.0.1@5.5";

const sample = (source: string, value: number): RawPriceSample => ({
  source,
  value,
  fetchedAt: "2026-12-04T00:00:00.000Z",
  sourceHash: `0x${source}`,
});

const serviceFor = (samples: (pair: SupportedPair) => RawPriceSample[]): QuorumService => ({
  async getEvaluation(pair, toleranceBps) {
    return evaluatePriceQuorum({ pair, samples: samples(pair), tolerancePct: toleranceBps / 10_000 });
  },
});

export function createFixtureQuorums(values: number[], quoteValues: number[]) {
  return {
    quorum: serviceFor(() =>
      values.map((value, i) => ({ ...sample(`s${i}`, value), ...(i === 0 ? { costGroupId: ORACLE_GROUP } : {}) })),
    ),
    quoteQuorum: serviceFor(() => quoteValues.map((value, i) => sample(`q${i}`, value))),
  };
}
