import { describe, expect, it } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { type BrowserVerifyInput, sha256Hex, verifyReceiptInBrowser } from "./verify-receipt.js";

const account = privateKeyToAccount(generatePrivateKey());
const payloadJson = JSON.stringify({ receiptId: "r1", pair: "HBAR-USDC", price: 0.048 });
const MIRROR = "https://mirror.test/api/v1/topics/0.0.1/messages/7";

async function setup(overrides: { envelope?: Record<string, unknown> } = {}) {
  const payloadHash = await sha256Hex(payloadJson);
  const signature = await account.signMessage({ message: { raw: payloadHash } });
  const input: BrowserVerifyInput = {
    receiptId: "r1",
    payloadJson,
    payloadHash,
    signature,
    signerAddress: account.address,
    hcs: { topicId: "0.0.1", sequenceNumber: 7, mirrorMessageUrl: MIRROR },
  };
  const envelope = { receiptId: "r1", payloadHash, signature, signer: account.address.toLowerCase(), ...overrides.envelope };
  const fetchImpl = (async () =>
    new Response(
      JSON.stringify({ message: btoa(JSON.stringify(envelope)), consensus_timestamp: "1796400001.000000000" }),
    )) as typeof fetch;
  return { input, fetchImpl };
}

describe("sha256Hex", () => {
  it("matches the known digest of 'abc'", async () => {
    expect(await sha256Hex("abc")).toBe("0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("verifyReceiptInBrowser", () => {
  it("verifies a genuine receipt", async () => {
    const { input, fetchImpl } = await setup();
    const result = await verifyReceiptInBrowser(input, fetchImpl);
    expect(result).toMatchObject({
      valid: true,
      checks: { payloadHashMatches: true, signatureValid: true, hcsMessageMatches: true },
      computedHash: input.payloadHash,
      hcsConsensusTimestamp: "1796400001.000000000",
    });
  });

  it("detects a tampered payload", async () => {
    const { input, fetchImpl } = await setup();
    const result = await verifyReceiptInBrowser({ ...input, payloadJson: payloadJson.replace("0.048", "0.049") }, fetchImpl);
    expect(result.valid).toBe(false);
    expect(result.checks.payloadHashMatches).toBe(false);
    expect(result.checks.signatureValid).toBe(true);
  });

  it("detects a forged signature", async () => {
    const { input, fetchImpl } = await setup();
    const forger = privateKeyToAccount(generatePrivateKey());
    const forged = await forger.signMessage({ message: { raw: input.payloadHash } });
    const result = await verifyReceiptInBrowser({ ...input, signature: forged }, fetchImpl);
    expect(result.valid).toBe(false);
    expect(result.checks.signatureValid).toBe(false);
    const garbage = await verifyReceiptInBrowser({ ...input, signature: "0x1234" }, fetchImpl);
    expect(garbage.checks.signatureValid).toBe(false);
  });

  it("detects a mismatched HCS envelope", async () => {
    const { input, fetchImpl } = await setup({ envelope: { payloadHash: `0x${"0".repeat(64)}` } });
    const result = await verifyReceiptInBrowser(input, fetchImpl);
    expect(result.valid).toBe(false);
    expect(result.checks.hcsMessageMatches).toBe(false);
    expect(result.checks.payloadHashMatches).toBe(true);
  });

  it("fails cleanly when the mirror node is unavailable or the receipt has no anchor", async () => {
    const { input } = await setup();
    const down = (async () => new Response("{}", { status: 503 })) as typeof fetch;
    const unavailable = await verifyReceiptInBrowser(input, down);
    expect(unavailable).toMatchObject({ valid: false, error: "mirror node HTTP 503" });
    const unanchored = await verifyReceiptInBrowser({ ...input, hcs: null }, down);
    expect(unanchored.checks.hcsMessageMatches).toBe(false);
  });
});
