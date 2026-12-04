import { afterEach, describe, expect, it } from "vitest";
import {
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
});
