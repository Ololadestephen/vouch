import { describe, expect, it } from "vitest";
import { VouchClient } from "./index.js";

function fakeFetch(body: unknown, status = 200) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return new Response(JSON.stringify(body), { status });
  }) as typeof globalThis.fetch;
  return { calls, impl };
}

describe("VouchClient", () => {
  it("builds the price URL and strips trailing slashes", () => {
    const client = new VouchClient({ baseUrl: "http://localhost:4021//" });
    expect(client.priceUrl("HBAR-USDC")).toBe("http://localhost:4021/v1/price?pair=HBAR-USDC");
  });

  it("parses a price response", async () => {
    const { calls, impl } = fakeFetch({ pair: "BTC-USD", status: "AGREED", price: 100000, timestamp: "t" });
    const client = new VouchClient({ baseUrl: "http://x", fetch: impl });
    const price = await client.getPrice("BTC-USD");
    expect(price.price).toBe(100000);
    expect(calls).toEqual(["http://x/v1/price?pair=BTC-USD"]);
  });

  it("builds receipt URLs and fetches receipts and verifications", async () => {
    const { calls, impl } = fakeFetch({ receiptId: "abc", valid: true });
    const client = new VouchClient({ baseUrl: "http://x", fetch: impl });
    expect(client.receiptUrl("a b")).toBe("http://x/v1/receipt/a%20b");
    expect((await client.getReceipt("abc")).receiptId).toBe("abc");
    expect((await client.verifyReceipt("abc")).valid).toBe(true);
    expect(calls).toEqual(["http://x/v1/receipt/abc", "http://x/v1/receipt/abc/verify"]);
  });

  it("reads the public books", async () => {
    const { calls, impl } = fakeFetch({ summary: { paidCallsTotal: 2 } });
    const books = await new VouchClient({ baseUrl: "http://x", fetch: impl }).getBooks();
    expect(books.summary.paidCallsTotal).toBe(2);
    expect(calls).toEqual(["http://x/v1/books"]);
  });

  it("builds the signal URL and fetches signals", async () => {
    const { calls, impl } = fakeFetch({ asset: "BTC", stance: "bullish", status: "AGREED", votes: [] });
    const client = new VouchClient({ baseUrl: "http://x", fetch: impl });
    expect(client.signalUrl("BTC")).toBe("http://x/v1/signal?asset=BTC");
    expect((await client.getSignal("BTC")).stance).toBe("bullish");
    expect(calls).toEqual(["http://x/v1/signal?asset=BTC"]);
  });

  it("reads health", async () => {
    const { calls, impl } = fakeFetch({ status: "ok", milestone: "M1" });
    const health = await new VouchClient({ baseUrl: "http://x", fetch: impl }).getHealth();
    expect(health.milestone).toBe("M1");
    expect(calls).toEqual(["http://x/health"]);
  });

  it("throws on a non-2xx response such as an unpaid 402", async () => {
    const { impl } = fakeFetch({}, 402);
    const client = new VouchClient({ baseUrl: "http://x", fetch: impl });
    await expect(client.getPrice("HBAR-USDC")).rejects.toThrow("HTTP 402");
  });
});
