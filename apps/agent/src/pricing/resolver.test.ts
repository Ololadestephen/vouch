import { describe, expect, it } from "vitest";
import { InsufficientSourcesError } from "../quorum/engine.js";
import type { QuorumService } from "../quorum/service.js";
import { createPriceResolver, quoteAtomicFor } from "./resolver.js";

const quorumWith = (behaviour: () => Promise<{ status: "AGREED" | "DISPUTED" }>) =>
  ({ getEvaluation: behaviour }) as unknown as QuorumService;

describe("quoteAtomicFor", () => {
  it("uses the base price when the query is invalid", async () => {
    const quoteQuorum = quorumWith(async () => ({ status: "DISPUTED" }));
    expect(await quoteAtomicFor({ quoteQuorum, query: null, basePriceAtomic: "5000" })).toBe("5000");
  });

  it("halves the price when the free sources dispute", async () => {
    const quoteQuorum = quorumWith(async () => ({ status: "DISPUTED" }));
    const query = { pair: "HBAR-USDC" as const, toleranceBps: 50 };
    expect(await quoteAtomicFor({ quoteQuorum, query, basePriceAtomic: "5000" })).toBe("2500");
  });

  it("falls back to the base price when no source answers", async () => {
    const quoteQuorum = quorumWith(async () => {
      throw new InsufficientSourcesError("none");
    });
    const query = { pair: "BTC-USD" as const, toleranceBps: 50 };
    expect(await quoteAtomicFor({ quoteQuorum, query, basePriceAtomic: "5000" })).toBe("5000");
  });

  it("rethrows unexpected errors", async () => {
    const quoteQuorum = quorumWith(async () => {
      throw new Error("boom");
    });
    const query = { pair: "BTC-USD" as const, toleranceBps: 50 };
    await expect(quoteAtomicFor({ quoteQuorum, query, basePriceAtomic: "5000" })).rejects.toThrow("boom");
  });
});

describe("createPriceResolver", () => {
  it("reads the pair and tolerance from the request adapter", async () => {
    const seen: [string, number][] = [];
    const quoteQuorum = {
      getEvaluation: async (pair: string, tolerance: number) => {
        seen.push([pair, tolerance]);
        return { status: "AGREED" };
      },
    } as unknown as QuorumService;
    const resolve = createPriceResolver({ getBasePriceAtomic: () => "4000", asset: "0.0.429274", quoteQuorum });
    const params: Record<string, string> = { pair: "BTC-USD", toleranceBps: "100" };
    const quote = await resolve({ adapter: { getQueryParam: (name) => params[name] } });
    expect(quote).toEqual({ amount: "4000", asset: "0.0.429274" });
    expect(seen).toEqual([["BTC-USD", 100]]);
  });
});
