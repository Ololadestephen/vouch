import { PrivateKey } from "@hiero-ledger/sdk";
import { describe, expect, it } from "vitest";
import { canonicalJson, createEcdsaSigner, hashPayload, verifyAnswerSignature } from "./signer.js";

const payload = { b: 2, a: { z: [1, { y: 1, x: 2 }], k: null }, c: "text" };

describe("canonical hashing", () => {
  it("is independent of key order", () => {
    const reordered = { c: "text", a: { k: null, z: [1, { x: 2, y: 1 }] }, b: 2 };
    expect(canonicalJson(payload)).toBe(canonicalJson(reordered));
    expect(hashPayload(payload)).toBe(hashPayload(reordered));
    expect(hashPayload(payload)).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it("changes when a value changes", () => {
    expect(hashPayload(payload)).not.toBe(hashPayload({ ...payload, b: 3 }));
  });
});

describe("ECDSA answer signer", () => {
  const key = PrivateKey.generateECDSA();
  const signer = createEcdsaSigner(key.toStringRaw());

  it("derives the same EVM address as the Hedera key", () => {
    expect(signer.address).toBe(`0x${key.publicKey.toEvmAddress()}`);
  });

  it("signs and verifies a payload", async () => {
    const payloadHash = hashPayload(payload);
    const signature = await signer.signHash(payloadHash);
    expect(await verifyAnswerSignature({ payload, payloadHash, signature, signerAddress: signer.address })).toEqual({
      payloadHashMatches: true,
      signatureValid: true,
    });
  });

  it("detects a tampered payload", async () => {
    const payloadHash = hashPayload(payload);
    const signature = await signer.signHash(payloadHash);
    const result = await verifyAnswerSignature({
      payload: { ...payload, b: 3 },
      payloadHash,
      signature,
      signerAddress: signer.address,
    });
    expect(result.payloadHashMatches).toBe(false);
  });

  it("detects a tampered signature and a wrong signer", async () => {
    const payloadHash = hashPayload(payload);
    const signature = await signer.signHash(payloadHash);
    const other = createEcdsaSigner(PrivateKey.generateECDSA().toStringRaw());
    const forged = await other.signHash(payloadHash);
    expect((await verifyAnswerSignature({ payload, payloadHash, signature: forged, signerAddress: signer.address })).signatureValid).toBe(false);
    expect((await verifyAnswerSignature({ payload, payloadHash, signature: "0x1234", signerAddress: signer.address })).signatureValid).toBe(false);
  });
});
