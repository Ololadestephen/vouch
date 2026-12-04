import { type Hex, verifyMessage } from "viem";

export type BrowserVerifyInput = {
  receiptId: string;
  payloadJson: string;
  payloadHash: Hex;
  signature: Hex;
  signerAddress: Hex;
  hcs: { topicId: string; sequenceNumber: number; mirrorMessageUrl: string } | null;
};

export type BrowserVerifyResult = {
  valid: boolean;
  checks: { payloadHashMatches: boolean; signatureValid: boolean; hcsMessageMatches: boolean };
  computedHash: Hex;
  hcsConsensusTimestamp: string | null;
  error?: string;
};

type Envelope = { receiptId?: string; payloadHash?: string; signature?: string; signer?: string };

export async function sha256Hex(text: string): Promise<Hex> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `0x${hex}`;
}

function decodeBase64Utf8(value: string): string {
  const binary = atob(value);
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

async function checkSignature(input: BrowserVerifyInput): Promise<boolean> {
  const valid = await verifyMessage({
    address: input.signerAddress,
    message: { raw: input.payloadHash },
    signature: input.signature,
  }).catch(() => false);
  return valid;
}

async function checkHcs(
  input: BrowserVerifyInput,
  fetchImpl: typeof fetch,
): Promise<{ matches: boolean; consensusTimestamp: string | null; error?: string }> {
  if (!input.hcs) return { matches: false, consensusTimestamp: null, error: "receipt has no HCS anchor" };
  try {
    const response = await fetchImpl(input.hcs.mirrorMessageUrl);
    if (!response.ok) return { matches: false, consensusTimestamp: null, error: `mirror node HTTP ${response.status}` };
    const body = (await response.json()) as { message: string; consensus_timestamp: string };
    const envelope = JSON.parse(decodeBase64Utf8(body.message)) as Envelope;
    const matches =
      envelope.receiptId === input.receiptId &&
      envelope.payloadHash === input.payloadHash &&
      envelope.signature === input.signature &&
      envelope.signer?.toLowerCase() === input.signerAddress.toLowerCase();
    return { matches, consensusTimestamp: body.consensus_timestamp };
  } catch (error) {
    return { matches: false, consensusTimestamp: null, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function verifyReceiptInBrowser(
  input: BrowserVerifyInput,
  fetchImpl: typeof fetch = fetch,
): Promise<BrowserVerifyResult> {
  const computedHash = await sha256Hex(input.payloadJson);
  const payloadHashMatches = computedHash.toLowerCase() === input.payloadHash.toLowerCase();
  const [signatureValid, hcs] = await Promise.all([checkSignature(input), checkHcs(input, fetchImpl)]);
  return {
    valid: payloadHashMatches && signatureValid && hcs.matches,
    checks: { payloadHashMatches, signatureValid, hcsMessageMatches: hcs.matches },
    computedHash,
    hcsConsensusTimestamp: hcs.consensusTimestamp,
    error: hcs.error,
  };
}
