import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type AnswerSigner, type Hex, canonicalJson, hashPayload, verifyAnswerSignature } from "../signing/signer.js";
import type { QuorumEvaluation } from "../quorum/types.js";
import type { ReceiptFilter, ReceiptHcs, ReceiptPayment, ReceiptsStore, StoredReceipt } from "../storage/receipts-db.js";

export const PRICE_ENDPOINT = "/v1/price";

export type SignedPricePayload = {
  receiptId: string;
  endpoint: typeof PRICE_ENDPOINT;
  pair: string;
  price: number;
  status: string;
  spreadPct: number;
  tolerancePct: number;
  sources: QuorumEvaluation["sources"];
  failedSources: QuorumEvaluation["failedSources"];
  timestamp: string;
  chain: string;
  agentAccountId: string;
};

export type AnswerHcsEnvelope = {
  v: 1;
  type: "answer";
  receiptId: string;
  endpoint: string;
  pair: string;
  price: number;
  status: string;
  payloadHash: Hex;
  signer: Hex;
  signature: Hex;
  timestamp: string;
};

export type AnswersPublisher = { publishAnswer(envelope: AnswerHcsEnvelope): Promise<ReceiptHcs> };

export type HcsMessageFetcher = (
  topicId: string,
  sequenceNumber: number,
) => Promise<{ message: string; consensusTimestamp: string } | undefined>;

export type ReceiptVerification = {
  receiptId: string;
  valid: boolean;
  checks: { payloadHashMatches: boolean; signatureValid: boolean; hcsMessageMatches: boolean };
  hcsConsensusTimestamp: string | null;
};

export type ReceiptService = {
  readonly store: ReceiptsStore;
  issuePriceReceipt(evaluation: QuorumEvaluation): Promise<StoredReceipt>;
  attachPayment(receiptId: string, payment: ReceiptPayment): void;
  get(id: string): StoredReceipt | undefined;
  list(filter?: ReceiptFilter): StoredReceipt[];
  verify(id: string, fetchHcsMessage: HcsMessageFetcher): Promise<ReceiptVerification | undefined>;
};

export type ReceiptServiceDeps = {
  store: ReceiptsStore;
  signer: AnswerSigner;
  publisher: AnswersPublisher;
  chain: string;
  agentAccountId: string;
};

const envelopeSchema = z.object({
  receiptId: z.string(),
  payloadHash: z.string(),
  signature: z.string(),
  signer: z.string(),
});

const payloadSchema = z.object({
  pair: z.string(),
  spreadPct: z.number(),
  tolerancePct: z.number(),
  sources: z.array(z.unknown()),
  failedSources: z.array(z.unknown()),
  timestamp: z.string(),
});

export function parsePricePayload(payloadJson: string) {
  return payloadSchema.parse(JSON.parse(payloadJson));
}

function parseEnvelope(message: string) {
  let json: unknown = null;
  try {
    json = JSON.parse(message);
  } catch {
    json = null;
  }
  return envelopeSchema.safeParse(json).data;
}

export function createReceiptService(deps: ReceiptServiceDeps): ReceiptService {
  const { store, signer, publisher } = deps;

  return {
    store,

    async issuePriceReceipt(evaluation) {
      const payload: SignedPricePayload = {
        receiptId: randomUUID(),
        endpoint: PRICE_ENDPOINT,
        pair: evaluation.pair,
        price: evaluation.price,
        status: evaluation.status,
        spreadPct: evaluation.spreadPct,
        tolerancePct: evaluation.tolerancePct,
        sources: evaluation.sources,
        failedSources: evaluation.failedSources,
        timestamp: evaluation.evaluatedAt,
        chain: deps.chain,
        agentAccountId: deps.agentAccountId,
      };
      const payloadHash = hashPayload(payload);
      const signature = await signer.signHash(payloadHash);
      const hcs = await publisher.publishAnswer({
        v: 1,
        type: "answer",
        receiptId: payload.receiptId,
        endpoint: payload.endpoint,
        pair: payload.pair,
        price: payload.price,
        status: payload.status,
        payloadHash,
        signer: signer.address,
        signature,
        timestamp: payload.timestamp,
      });
      const receipt: StoredReceipt = {
        id: payload.receiptId,
        endpoint: payload.endpoint,
        query: payload.pair,
        status: evaluation.status,
        price: evaluation.price,
        payloadJson: canonicalJson(payload),
        payloadHash,
        signature,
        signerAddress: signer.address,
        chain: deps.chain,
        hcs,
        payment: null,
        createdAt: new Date().toISOString(),
      };
      store.insert(receipt);
      return receipt;
    },

    attachPayment: (receiptId, payment) => store.attachPayment(receiptId, payment),
    get: (id) => store.getById(id),
    list: (filter) => store.list(filter),

    async verify(id, fetchHcsMessage) {
      const receipt = store.getById(id);
      if (!receipt) return undefined;
      const { payloadHashMatches, signatureValid } = await verifyAnswerSignature({
        payload: JSON.parse(receipt.payloadJson),
        payloadHash: receipt.payloadHash as Hex,
        signature: receipt.signature as Hex,
        signerAddress: receipt.signerAddress as Hex,
      });
      const onChain = receipt.hcs ? await fetchHcsMessage(receipt.hcs.topicId, receipt.hcs.sequenceNumber) : undefined;
      const envelope = onChain ? parseEnvelope(onChain.message) : undefined;
      const hcsMessageMatches =
        envelope?.receiptId === receipt.id &&
        envelope.payloadHash === receipt.payloadHash &&
        envelope.signature === receipt.signature &&
        envelope.signer === receipt.signerAddress;
      return {
        receiptId: receipt.id,
        valid: payloadHashMatches && signatureValid && hcsMessageMatches,
        checks: { payloadHashMatches, signatureValid, hcsMessageMatches },
        hcsConsensusTimestamp: onChain?.consensusTimestamp ?? null,
      };
    },
  };
}
