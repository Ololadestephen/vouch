import { afterEach, describe, expect, it } from "vitest";
import {
  countPostSeedTopUps,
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

describe("mainnet HashScan URLs", () => {
  it("point at hashscan.io/mainnet while the defaults stay on testnet", () => {
    expect(hashScanTxUrl("0.0.5@1.2", "hedera:mainnet")).toBe("https://hashscan.io/mainnet/transaction/0.0.5-1-000000002");
    expect(hashScanTopicUrl("0.0.9", "hedera:mainnet")).toBe("https://hashscan.io/mainnet/topic/0.0.9");
    expect(hashScanAccountUrl("0.0.7", "hedera:mainnet")).toBe("https://hashscan.io/mainnet/account/0.0.7");
    expect(hashScanTxUrl("0.0.5@1.2", "hedera:testnet")).toBe(hashScanTxUrl("0.0.5@1.2"));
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

  describe("countPostSeedTopUps", () => {
    const SEED_ISO = "2026-12-04T09:36:51.849Z";
    const SEED_ID = "0.0.2-1796377005-271750865";
    const tx = (id: string, consensus: string, amount: number, result = "SUCCESS") => ({
      transaction_id: id,
      consensus_timestamp: consensus,
      result,
      name: "CRYPTOTRANSFER",
      transfers: [
        { account: "0.0.9", amount },
        { account: "0.0.3", amount: -amount },
      ],
    });
    const serve = (transactions: unknown[]) => {
      const urls: string[] = [];
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        urls.push(String(input));
        return new Response(JSON.stringify({ transactions }));
      }) as typeof fetch;
      return urls;
    };

    it("counts zero when only the seed deposit exists", async () => {
      const urls = serve([tx(SEED_ID, "1796377011.100000000", 2_000_000_000)]);
      expect(await countPostSeedTopUps("http://m", "0.0.9", SEED_ISO, "0.0.2@1796377005.271750865")).toBe(0);
      expect(urls[0]).toContain("account.id=0.0.9&timestamp=gte:1796377010&transactiontype=CRYPTOTRANSFER");
    });

    it("counts a real post-seed top-up", async () => {
      serve([tx(SEED_ID, "1796377011.100000000", 2_000_000_000), tx("0.0.5-1796400000-000000001", "1796400005.000000000", 1_000_000_000)]);
      expect(await countPostSeedTopUps("http://m", "0.0.9", SEED_ISO, SEED_ID)).toBe(1);
    });

    it("ignores sub-HBAR refunds, failed transfers and debits", async () => {
      serve([
        tx("0.0.5-1796400000-000000002", "1796400005.000000000", 5_000_000),
        tx("0.0.5-1796400000-000000003", "1796400006.000000000", 1_000_000_000, "INSUFFICIENT_PAYER_BALANCE"),
        tx("0.0.5-1796400000-000000004", "1796400007.000000000", -1_000_000_000),
      ]);
      expect(await countPostSeedTopUps("http://m", "0.0.9", SEED_ISO, SEED_ID)).toBe(0);
    });
  });
});
