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
    const { calls, impl } = fakeFetch({ pair: "BTC-USD", status: "PENDING", price: null, timestamp: "t" });
    const client = new VouchClient({ baseUrl: "http://x", fetch: impl });
    const price = await client.getPrice("BTC-USD");
    expect(price.price).toBeNull();
    expect(calls).toEqual(["http://x/v1/price?pair=BTC-USD"]);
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
