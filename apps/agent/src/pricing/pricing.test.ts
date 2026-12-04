import { describe, expect, it } from "vitest";
import { parseToleranceBps, quotePriceAtomic } from "./pricing.js";
import { parsePriceQuery } from "./query.js";

describe("quotePriceAtomic", () => {
  it("charges the full price when agreed", () => {
    expect(quotePriceAtomic({ basePriceAtomic: "1000", status: "AGREED" })).toBe("1000");
  });

  it("halves the price when disputed", () => {
    expect(quotePriceAtomic({ basePriceAtomic: "1000", status: "DISPUTED" })).toBe("500");
  });

  it("applies a custom discount and floors at one atomic unit", () => {
    expect(quotePriceAtomic({ basePriceAtomic: "1000", status: "DISPUTED", disputedDiscountBps: 2500 })).toBe("750");
    expect(quotePriceAtomic({ basePriceAtomic: "1", status: "DISPUTED" })).toBe("1");
  });
});

describe("parseToleranceBps", () => {
  it("defaults when absent", () => expect(parseToleranceBps(null)).toBe(50));
  it("accepts integers from 1 to 1000", () => {
    expect(parseToleranceBps("1")).toBe(1);
    expect(parseToleranceBps("1000")).toBe(1000);
  });
  it("rejects everything else", () => {
    for (const raw of ["0", "1001", "-5", "1.5", "abc", ""]) expect(parseToleranceBps(raw)).toBeNull();
  });
});

describe("parsePriceQuery", () => {
  it("defaults to HBAR-USDC with 50 bps", () => {
    expect(parsePriceQuery(null, null)).toEqual({ pair: "HBAR-USDC", toleranceBps: 50 });
  });
  it("rejects unsupported pairs and bad tolerance", () => {
    expect(parsePriceQuery("ETH-USD", null)).toBeNull();
    expect(parsePriceQuery("SOL-USD", null)).toBeNull();
    expect(parsePriceQuery("BTC-USD", "0")).toBeNull();
  });
});
