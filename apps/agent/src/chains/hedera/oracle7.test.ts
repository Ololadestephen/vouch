import { describe, expect, it, vi } from "vitest";
import { createPriceSourceFetcher } from "../../quorum/sources.js";
import { type Oracle7CostEvent, createOracle7Source } from "./oracle7.js";

function setup(overrides: Partial<Parameters<typeof createOracle7Source>[0]> = {}) {
  let calls = 0;
  let clock = 1_000_000;
  const costs: Oracle7CostEvent[] = [];
  const paidFetch = vi.fn(async () => {
    calls += 1;
    return new Response(JSON.stringify({ price: 0.048 + calls / 1000 }));
  }) as unknown as typeof fetch;
  const source = createOracle7Source({
    oracle7Url: "https://oracle.test",
    paidFetch,
    readSettlement: () => ({ transaction: `0.0.7162784@1.${calls}`, payer: "0.0.1" }),
    readTerms: () => ({ amountTinybars: "1000000", payTo: "0.0.11716440" }),
    onCostPaid: (cost) => costs.push(cost),
    now: () => clock,
    ...overrides,
  });
  return { source, paidFetch, costs, advance: (ms: number) => (clock += ms) };
}

describe("oracle7 paid source", () => {
  it("pays once and serves the cached sample within 30 seconds", async () => {
    const { source, paidFetch, costs, advance } = setup();
    const first = await source.fetchPrice("HBAR-USDC");
    advance(29_000);
    const second = await source.fetchPrice("HBAR-USDC");
    expect(second).toBe(first);
    expect(first).toMatchObject({ source: "oracle7", value: 0.049, costGroupId: "oracle7:0.0.7162784@1.1" });
    expect(paidFetch).toHaveBeenCalledTimes(1);
    expect(paidFetch).toHaveBeenCalledWith("https://oracle.test/quote/HBAR-USD", expect.anything());
    expect(costs).toEqual([
      expect.objectContaining({
        pair: "HBAR-USDC",
        oraclePair: "HBAR-USD",
        amountTinybars: "1000000",
        payTo: "0.0.11716440",
        txId: "0.0.7162784@1.1",
        observedPrice: 0.049,
      }),
    ]);
  });

  it("shares one in-flight payment across concurrent callers", async () => {
    const { source, paidFetch, costs } = setup();
    const results = await Promise.all([1, 2, 3].map(() => source.fetchPrice("HBAR-USDC")));
    expect(new Set(results.map((r) => ("costGroupId" in r ? r.costGroupId : null))).size).toBe(1);
    expect(paidFetch).toHaveBeenCalledTimes(1);
    expect(costs).toHaveLength(1);
  });

  it("pays again with a new cost group after the cache expires", async () => {
    const { source, paidFetch, costs, advance } = setup();
    const first = await source.fetchPrice("HBAR-USDC");
    advance(30_001);
    const second = await source.fetchPrice("HBAR-USDC");
    expect(paidFetch).toHaveBeenCalledTimes(2);
    expect(costs).toHaveLength(2);
    expect("costGroupId" in first && "costGroupId" in second && first.costGroupId !== second.costGroupId).toBe(true);
  });

  it("caches per pair", async () => {
    const { source, paidFetch } = setup();
    await source.fetchPrice("HBAR-USDC");
    await source.fetchPrice("BTC-USD");
    expect(paidFetch).toHaveBeenCalledTimes(2);
    expect(paidFetch).toHaveBeenLastCalledWith("https://oracle.test/quote/BTC-USD", expect.anything());
  });

  it("makes no payment while paused", async () => {
    const { source, paidFetch, costs } = setup({ isPaused: () => true });
    const result = await source.fetchPrice("HBAR-USDC");
    expect(result).toMatchObject({ source: "oracle7", error: expect.stringContaining("paused") });
    expect(paidFetch).not.toHaveBeenCalled();
    expect(costs).toHaveLength(0);
  });

  it("does not cache HTTP errors or malformed bodies", async () => {
    const bodies = [new Response("boom", { status: 500 }), new Response("not json"), new Response('{"price":-1}')];
    const paidFetch = vi.fn(async () => bodies.shift() ?? new Response('{"price":0.05}')) as unknown as typeof fetch;
    const { source } = setup({ paidFetch, readSettlement: () => undefined });
    expect(await source.fetchPrice("HBAR-USDC")).toMatchObject({ error: "HTTP 500" });
    expect(await source.fetchPrice("HBAR-USDC")).toHaveProperty("error");
    expect(await source.fetchPrice("HBAR-USDC")).toHaveProperty("error");
    expect(await source.fetchPrice("HBAR-USDC")).toMatchObject({ value: 0.05 });
    expect(paidFetch).toHaveBeenCalledTimes(4);
  });

  it("records the cost even when a settled payment returns an unusable body", async () => {
    const paidFetch = (async () => new Response('{"price":"n/a"}')) as unknown as typeof fetch;
    const { source, costs } = setup({ paidFetch });
    expect(await source.fetchPrice("HBAR-USDC")).toHaveProperty("error");
    expect(costs).toHaveLength(1);
    expect(costs[0]?.observedPrice).toBe(0);
  });
});

describe("createPriceSourceFetcher", () => {
  const fakeFetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("coinbase")) return new Response('{"data":{"amount":"0.048"}}');
    if (url.includes("kraken")) return new Response('{"result":{"X":{"c":["0.0481"]}}}');
    if (url.includes("okx")) return new Response('{"data":[{"last":"0.0479"}]}');
    return new Response('{"priceUsd":"0.04805"}');
  }) as typeof fetch;

  it("combines four free sources and the paid oracle7 sample", async () => {
    const { source } = setup();
    const { samples, failedSources } = await createPriceSourceFetcher(source, fakeFetch)("HBAR-USDC");
    expect(samples.map((s) => s.source).sort((a, b) => a.localeCompare(b))).toEqual(["coinbase", "kraken", "okx", "oracle7", "saucerswap"]);
    expect(samples.find((s) => s.source === "oracle7")?.costGroupId).toBeDefined();
    expect(failedSources).toEqual([]);
  });

  it("reports a failed paid source without losing the free ones", async () => {
    const { source } = setup({ isPaused: () => true });
    const { samples, failedSources } = await createPriceSourceFetcher(source, fakeFetch)("HBAR-USDC");
    expect(samples).toHaveLength(4);
    expect(failedSources.map((f) => f.source)).toEqual(["oracle7"]);
  });

  it("works without a paid source", async () => {
    const { samples } = await createPriceSourceFetcher(undefined, fakeFetch)("HBAR-USDC");
    expect(samples).toHaveLength(4);
  });
});
