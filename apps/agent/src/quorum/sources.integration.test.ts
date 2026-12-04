import { describe, expect, it } from "vitest";
import { fetchPriceSources } from "./sources.js";
import { SUPPORTED_PAIRS } from "./types.js";

describe("live price sources", () => {
  it.each(SUPPORTED_PAIRS)("%s returns four parseable samples", async (pair) => {
    const { samples, failedSources } = await fetchPriceSources(pair);
    expect(failedSources).toEqual([]);
    expect(samples).toHaveLength(4);
  });
});
