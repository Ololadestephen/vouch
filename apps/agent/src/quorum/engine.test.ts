import { describe, expect, it } from "vitest";
import { InsufficientSourcesError, computeMedian, evaluatePriceQuorum } from "./engine.js";
import type { RawPriceSample } from "./types.js";

const sample = (source: string, value: number): RawPriceSample => ({
  source,
  value,
  fetchedAt: "2026-12-04T00:00:00.000Z",
  sourceHash: `0x${source}`,
});

const evaluate = (values: number[], tolerancePct?: number) =>
  evaluatePriceQuorum({
    pair: "HBAR-USDC",
    samples: values.map((value, i) => sample(`s${i}`, value)),
    tolerancePct,
  });

describe("computeMedian", () => {
  it("takes the middle of an odd count", () => expect(computeMedian([3, 1, 2])).toBe(2));
  it("averages the two middle values of an even count", () => expect(computeMedian([4, 1, 3, 2])).toBe(2.5));
  it("does not mutate its input", () => {
    const input = [3, 1, 2];
    computeMedian(input);
    expect(input).toEqual([3, 1, 2]);
  });
});

describe("evaluatePriceQuorum", () => {
  it("agrees when all four sources are within tolerance", () => {
    const result = evaluate([0.1, 0.1001, 0.0999, 0.1002]);
    expect(result.status).toBe("AGREED");
    expect(result.inToleranceCount).toBe(4);
    expect(result.sources.every((s) => !s.outlier)).toBe(true);
  });

  it("agrees with three sources and flags one drifting outlier", () => {
    const result = evaluate([0.1, 0.1001, 0.12]);
    expect(result.status).toBe("AGREED");
    expect(result.price).toBe(0.1001);
    expect(result.sources.filter((s) => s.outlier).map((s) => s.value)).toEqual([0.12]);
  });

  it("is disputed when three sources are dispersed", () => {
    const result = evaluate([0.08, 0.1, 0.12]);
    expect(result.status).toBe("DISPUTED");
    expect(result.inToleranceCount).toBe(1);
  });

  it("is disputed when four sources split two against two", () => {
    expect(evaluate([0.1, 0.1, 0.2, 0.2]).status).toBe("DISPUTED");
  });

  it("is disputed with only two sources", () => {
    const result = evaluate([0.1, 0.1]);
    expect(result.status).toBe("DISPUTED");
    expect(result.sources).toHaveLength(2);
  });

  it("throws when there are no valid samples", () => {
    expect(() => evaluate([])).toThrow(InsufficientSourcesError);
    expect(() => evaluate([0, -1, Number.NaN, Number.POSITIVE_INFINITY])).toThrow(InsufficientSourcesError);
  });

  it("respects a custom tolerance", () => {
    const values = [0.1, 0.101, 0.102];
    expect(evaluate(values, 0.001).status).toBe("DISPUTED");
    expect(evaluate(values, 0.02).status).toBe("AGREED");
  });

  it("computes spread against the median and records failed sources", () => {
    const result = evaluatePriceQuorum({
      pair: "BTC-USD",
      samples: [sample("a", 99), sample("b", 100), sample("c", 101)],
      failedSources: [{ source: "d", error: "timeout", fetchedAt: "t" }],
    });
    expect(result.spreadPct).toBeCloseTo(0.02);
    expect(result.failedSources).toHaveLength(1);
    expect(result.tolerancePct).toBe(0.005);
    expect(result.minSources).toBe(3);
  });
});
