import { PrivateKey } from "@hiero-ledger/sdk";
import { describe, expect, it } from "vitest";
import { DEFAULT_VOUCH_URL, VouchClient, createVouchClient } from "./index.js";

function fakeFetch(body: unknown, status = 200) {
  const calls: string[] = [];
  const impl = (async (input: RequestInfo | URL) => {
    calls.push(input instanceof Request ? input.url : String(input));
    return new Response(JSON.stringify(body), { status });
  }) as typeof globalThis.fetch;
  return { calls, impl };
}

describe("VouchClient URLs", () => {
  it("defaults to the public Fly.io agent", () => {
    expect(DEFAULT_VOUCH_URL).toBe("https://usevouch.fly.dev");
    expect(createVouchClient().priceUrl()).toBe("https://usevouch.fly.dev/v1/price?pair=HBAR-USDC");
  });

  it("builds price, signal and receipt URLs and strips trailing slashes", () => {
    const client = new VouchClient({ baseUrl: "http://localhost:4021//" });
    expect(client.priceUrl("BTC-USD")).toBe("http://localhost:4021/v1/price?pair=BTC-USD");
    expect(client.priceUrl("BTC-USD", 100)).toBe("http://localhost:4021/v1/price?pair=BTC-USD&toleranceBps=100");
    expect(client.signalUrl()).toBe("http://localhost:4021/v1/signal?asset=HBAR");
    expect(client.signalUrl("BTC")).toBe("http://localhost:4021/v1/signal?asset=BTC");
    expect(client.receiptUrl("a b")).toBe("http://localhost:4021/v1/receipt/a%20b");
  });
});

describe("VouchClient calls", () => {
  const client = (body: unknown, status = 200) => {
    const { calls, impl } = fakeFetch(body, status);
    return { calls, client: createVouchClient({ baseUrl: "http://x", fetch: impl }) };
  };

  it("price() uses the default pair and tolerance option", async () => {
    const { calls, client: c } = client({ pair: "HBAR-USDC", status: "AGREED", price: 0.05 });
    expect((await c.price()).price).toBe(0.05);
    await c.price("BTC-USD", { toleranceBps: 25 });
    expect(calls).toEqual(["http://x/v1/price?pair=HBAR-USDC", "http://x/v1/price?pair=BTC-USD&toleranceBps=25"]);
  });

  it("signal() defaults to HBAR", async () => {
    const { calls, client: c } = client({ asset: "HBAR", stance: "bullish" });
    expect((await c.signal()).stance).toBe("bullish");
    expect(calls).toEqual(["http://x/v1/signal?asset=HBAR"]);
  });

  it("receipt() and verify() hit the receipt endpoints", async () => {
    const { calls, client: c } = client({ receiptId: "abc", valid: true });
    expect((await c.receipt("abc")).receiptId).toBe("abc");
    expect((await c.verify("abc")).valid).toBe(true);
    expect(calls).toEqual(["http://x/v1/receipt/abc", "http://x/v1/receipt/abc/verify"]);
  });

  it("books(), health(), agentCard() and ucp() hit their endpoints", async () => {
    const { calls, client: c } = client({ ok: true, summary: { paidCallsTotal: 2 } });
    expect((await c.books()).summary.paidCallsTotal).toBe(2);
    await c.health();
    await c.agentCard();
    await c.ucp();
    await c.identity();
    expect(calls).toEqual(["http://x/v1/books", "http://x/health", "http://x/.well-known/agent.json", "http://x/.well-known/ucp", "http://x/v1/identity"]);
  });

  it("reads mainnet books and builds a mainnet paid client", async () => {
    const { calls, client: c } = client({ summary: { paidCallsTotal: 1 } });
    expect((await c.books("mainnet")).summary.paidCallsTotal).toBe(1);
    await c.books();
    expect(calls).toEqual(["http://x/v1/books?network=mainnet", "http://x/v1/books"]);
    const paid = createVouchClient({
      baseUrl: "http://x",
      accountId: "0.0.10976863",
      privateKey: PrivateKey.generateECDSA().toStringRaw(),
      network: "hedera:mainnet",
    });
    expect(paid.priceUrl()).toBe("http://x/v1/price?pair=HBAR-USDC");
  });

  it("keeps the get* aliases", async () => {
    const { calls, client: c } = client({});
    await Promise.all([c.getPrice("BTC-USD"), c.getSignal("BTC"), c.getReceipt("r"), c.verifyReceipt("r"), c.getBooks(), c.getHealth()]);
    expect(calls).toHaveLength(6);
  });

  it("tells a read-only client how to pay when it gets a 402", async () => {
    const { client: c } = client({}, 402);
    await expect(c.price()).rejects.toThrow(/pass \{ accountId, privateKey \}/);
  });

  it("throws on other non-2xx responses", async () => {
    const { client: c } = client({}, 500);
    await expect(c.health()).rejects.toThrow("HTTP 500");
  });
});

describe("paid client construction", () => {
  it("requires both accountId and privateKey", () => {
    expect(() => createVouchClient({ accountId: "0.0.1" })).toThrow("Both accountId and privateKey are required for paid calls");
    expect(() => createVouchClient({ privateKey: "00" })).toThrow("Both accountId and privateKey are required for paid calls");
  });

  it("builds a paid client from a fresh ECDSA key and passes non-402 responses through", async () => {
    const { calls, impl } = fakeFetch({ status: "ok" });
    const paid = createVouchClient({
      baseUrl: "http://x",
      accountId: "0.0.1234",
      privateKey: PrivateKey.generateECDSA().toStringRaw(),
      fetch: impl,
    });
    expect((await paid.health()).status).toBe("ok");
    expect(calls).toEqual(["http://x/health"]);
  });
});
