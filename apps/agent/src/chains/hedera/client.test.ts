import { afterEach, describe, expect, it } from "vitest";
import {
  fetchAccountBalances,
  hashScanAccountUrl,
  hashScanTopicUrl,
  hashScanTxUrl,
  isTokenAssociated,
  lookupAccountByEvmAddress,
  toMirrorTransactionId,
} from "./client.js";

describe("toMirrorTransactionId", () => {
  it("converts SDK format to mirror node format", () => {
    expect(toMirrorTransactionId("0.0.7162784@1796400000.123456789")).toBe("0.0.7162784-1796400000-123456789");
  });

  it("pads nanoseconds to nine digits", () => {
    expect(toMirrorTransactionId("0.0.5@1796400000.42")).toBe("0.0.5-1796400000-000000042");
  });

  it("passes through ids already in mirror format", () => {
    expect(toMirrorTransactionId("0.0.5-1796400000-000000042")).toBe("0.0.5-1796400000-000000042");
  });
});

describe("HashScan URLs", () => {
  it("builds testnet links", () => {
    expect(hashScanTxUrl("0.0.5@1.2")).toBe("https://hashscan.io/testnet/transaction/0.0.5-1-000000002");
    expect(hashScanTopicUrl("0.0.9")).toBe("https://hashscan.io/testnet/topic/0.0.9");
    expect(hashScanAccountUrl("0.0.7")).toBe("https://hashscan.io/testnet/account/0.0.7");
  });
});

describe("mirror node helpers", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });
  const respond = (status: number, body: unknown) => {
    globalThis.fetch = (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  };

  it("resolves an account by EVM address and returns undefined on 404", async () => {
    respond(200, { account: "0.0.123" });
    expect(await lookupAccountByEvmAddress("http://m", "0xabc")).toBe("0.0.123");
    respond(404, {});
    expect(await lookupAccountByEvmAddress("http://m", "0xabc")).toBeUndefined();
  });

  it("detects token association", async () => {
    respond(200, { tokens: [{ token_id: "0.0.429274" }] });
    expect(await isTokenAssociated("http://m", "0.0.1", "0.0.429274")).toBe(true);
    respond(200, { tokens: [] });
    expect(await isTokenAssociated("http://m", "0.0.1", "0.0.429274")).toBe(false);
  });

  it("reads HBAR and USDC balances", async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) =>
      new Response(
        JSON.stringify(
          String(input).includes("/tokens")
            ? { tokens: [{ token_id: "0.0.429274", balance: 2_500_000 }] }
            : { balance: { balance: 1_857_123_425 } },
        ),
      )) as typeof fetch;
    expect(await fetchAccountBalances("http://m", "0.0.1", "0.0.429274")).toEqual({
      hbarTinybars: 1_857_123_425,
      hbar: 18.57123425,
      usdcAtomic: 2_500_000,
      usdc: 2.5,
    });
  });

  it("treats a missing USDC association as zero and a missing account as an error", async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) =>
      String(input).includes("/tokens")
        ? new Response("{}", { status: 404 })
        : new Response(JSON.stringify({ balance: { balance: 100_000_000 } }))) as typeof fetch;
    expect((await fetchAccountBalances("http://m", "0.0.1", "0.0.429274")).usdcAtomic).toBe(0);
    globalThis.fetch = (async () => new Response("{}", { status: 404 })) as typeof fetch;
    await expect(fetchAccountBalances("http://m", "0.0.1", "0.0.429274")).rejects.toThrow(/not found/);
  });
});
