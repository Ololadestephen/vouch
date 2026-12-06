import { afterEach, describe, expect, it } from "vitest";
import { booksPath, formatClock, getTrackRecord, formatDate, formatPrice, formatTime, formatUsd, getBooks, getReceipts, shortAccount, shortHash } from "./api.js";

const original = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = original;
});

describe("formatters", () => {
  it("formats USD with precision that fits the magnitude", () => {
    expect(formatUsd(12.3456)).toBe("$12.35");
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(0.0442)).toBe("$0.0442");
    expect(formatUsd(0.004418)).toBe("$0.004418");
    expect(formatUsd(-0.0012)).toBe("-$0.001200");
  });

  it("formats prices", () => {
    expect(formatPrice(51233.4)).toBe("51233.40");
    expect(formatPrice(0.048775)).toBe("0.04877");
  });

  it("formats UTC times and dates", () => {
    expect(formatTime("2026-12-04T14:40:23.000Z")).toBe("Dec 4, 14:40 UTC");
    expect(formatDate("2026-12-04T09:36:51.849Z")).toBe("Dec 4, 2026");
  });

  it("shortens hashes and accounts", () => {
    expect(shortHash("0x1234567890abcdef1234567890abcdef")).toBe("0x123456…abcdef");
    expect(shortHash("0.0.123")).toBe("0.0.123");
    expect(shortAccount(null)).toBe("unknown");
    expect(shortAccount("0.0.11726403")).toBe("0.0.11726403");
  });
});

describe("fetchers", () => {
  it("returns null when the agent is unreachable or answers with an error", async () => {
    globalThis.fetch = (async () => {
      throw new Error("network down");
    }) as typeof fetch;
    expect(await getBooks()).toBeNull();
    expect(await getReceipts()).toBeNull();
    globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    expect(await getBooks()).toBeNull();
  });

  it("passes receipt filters as query parameters", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ receipts: [] }));
    }) as typeof fetch;
    expect(await getReceipts({ endpoint: "/v1/signal", status: "AGREED", buyer: "0.0.9", limit: 100 })).toEqual([]);
    const query = new URL(urls[0] ?? "").searchParams;
    expect(query.get("endpoint")).toBe("/v1/signal");
    expect(query.get("status")).toBe("AGREED");
    expect(query.get("buyer")).toBe("0.0.9");
    expect(query.get("limit")).toBe("100");
  });
});

describe("getTrackRecord", () => {
  it("reads /v1/track-record and returns null when the agent fails", async () => {
    const urls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      urls.push(String(input));
      return new Response(JSON.stringify({ generatedAt: "t", testnet: { totalAnswers: 3 }, mainnet: null }));
    }) as typeof fetch;
    expect((await getTrackRecord())?.testnet.totalAnswers).toBe(3);
    expect(urls[0]).toMatch(/\/v1\/track-record$/);
    globalThis.fetch = (async () => new Response("{}", { status: 500 })) as typeof fetch;
    expect(await getTrackRecord()).toBeNull();
  });
});

describe("booksPath", () => {
  it("links each network to its own books", () => {
    expect(booksPath("testnet")).toBe("/books");
    expect(booksPath("mainnet")).toBe("/books?network=mainnet");
  });
});

describe("formatClock", () => {
  it("shows the UTC time of day", () => {
    expect(formatClock("2026-12-06T09:26:14.000Z")).toBe("09:26 UTC");
  });
});
