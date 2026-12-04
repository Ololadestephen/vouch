import { createHash } from "node:crypto";
import { type Hex, verifyMessage } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export type { Hex };

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashPayload(payload: unknown): Hex {
  return `0x${createHash("sha256").update(canonicalJson(payload)).digest("hex")}`;
}

export type AnswerSigner = {
  readonly address: Hex;
  signHash(payloadHash: Hex): Promise<Hex>;
};

export function createEcdsaSigner(rawPrivateKeyHex: string): AnswerSigner {
  const key: Hex = rawPrivateKeyHex.startsWith("0x") ? (rawPrivateKeyHex as Hex) : `0x${rawPrivateKeyHex}`;
  const account = privateKeyToAccount(key);
  return {
    address: account.address.toLowerCase() as Hex,
    signHash: (payloadHash) => account.signMessage({ message: { raw: payloadHash } }),
  };
}

export async function verifyAnswerSignature(input: {
  payload: unknown;
  payloadHash: Hex;
  signature: Hex;
  signerAddress: Hex;
}): Promise<{ payloadHashMatches: boolean; signatureValid: boolean }> {
  const payloadHashMatches = hashPayload(input.payload) === input.payloadHash;
  const signatureValid = await verifyMessage({
    address: input.signerAddress,
    message: { raw: input.payloadHash },
    signature: input.signature,
  }).catch(() => false);
  return { payloadHashMatches, signatureValid };
}
