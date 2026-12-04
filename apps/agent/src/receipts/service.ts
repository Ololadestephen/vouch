import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type AnswerSigner, type Hex, canonicalJson, hashPayload, verifyAnswerSignature } from "../signing/signer.js";
import type { QuorumEvaluation } from "../quorum/types.js";
import type { SignalEvaluation } from "../signal/types.js";
import type { ReceiptFilter, ReceiptHcs, ReceiptPayment, ReceiptsStore, StoredReceipt } from "../storage/receipts-db.js";
import { parseJson, tryParseJson } from "../util/json.js";

export const PRICE_ENDPOINT = "/v1/price";
export const SIGNAL_ENDPOINT = "/v1/signal";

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
  sourcePolicy?: string;
  notice?: string;
};

export type PriceNotice = { sourcePolicy?: string; notice?: string };

export type SignedSignalPayload = {
  receiptId: string;
  endpoint: typeof SIGNAL_ENDPOINT;
  asset: string;
  stance: string;
  status: string;
  confidence: number;
  confidenceSource: string;
  agreementCount: number;
  totalVotes: number;
  headlines: SignalEvaluation["headlines"];
  feeds: SignalEvaluation["feeds"];
  failedFeeds: SignalEvaluation["failedFeeds"];
  votes: SignalEvaluation["votes"];
  failedClassifiers: SignalEvaluation["failedClassifiers"];
  timestamp: string;
  chain: string;
  agentAccountId: string;
};

export type AnswerHcsEnvelope = {
  v: 1;
  type: "answer";
  receiptId: string;
  endpoint: string;
  status: string;
  payloadHash: Hex;
  signer: Hex;
  signature: Hex;
  timestamp: string;
} & ({ pair: string; price: number } | { asset: string; stance: string; confidence: number });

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
  issuePriceReceipt(evaluation: QuorumEvaluation, extra?: PriceNotice): Promise<StoredReceipt>;
  issueSignalReceipt(evaluation: SignalEvaluation): Promise<StoredReceipt>;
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
  sourcePolicy: z.string().optional(),
  notice: z.string().optional(),
});

export function parsePricePayload(payloadJson: string) {
  return payloadSchema.parse(parseJson(payloadJson));
}

const signalPayloadSchema = z.object({
  asset: z.string(),
  stance: z.string(),
  confidence: z.number(),
  confidenceSource: z.string(),
  agreementCount: z.number(),
  totalVotes: z.number(),
  headlines: z.array(z.unknown()),
  feeds: z.array(z.unknown()),
  failedFeeds: z.array(z.unknown()),
  votes: z.array(z.unknown()),
  failedClassifiers: z.array(z.unknown()),
  timestamp: z.string(),
});

export function parseSignalPayload(payloadJson: string) {
  return signalPayloadSchema.parse(parseJson(payloadJson));
}

function parseEnvelope(message: string) {
  return envelopeSchema.safeParse(tryParseJson(message)).data;
}

export function createReceiptService(deps: ReceiptServiceDeps): ReceiptService {
  const { store, signer, publisher } = deps;

  async function issue(
    payload: SignedPricePayload | SignedSignalPayload,
    summary: { query: string; numeric: number; envelope: Record<string, string | number> },
  ): Promise<StoredReceipt> {
    const payloadHash = hashPayload(payload);
    const signature = await signer.signHash(payloadHash);
    const hcs = await publisher.publishAnswer({
      v: 1,
      type: "answer",
      receiptId: payload.receiptId,
      endpoint: payload.endpoint,
      ...summary.envelope,
      status: payload.status,
      payloadHash,
      signer: signer.address,
      signature,
      timestamp: payload.timestamp,
    } as AnswerHcsEnvelope);
    const receipt: StoredReceipt = {
      id: payload.receiptId,
      endpoint: payload.endpoint,
      query: summary.query,
      status: payload.status as StoredReceipt["status"],
      price: summary.numeric,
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
  }

  return {
    store,

    issuePriceReceipt(evaluation, extra) {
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
        ...(extra?.sourcePolicy ? { sourcePolicy: extra.sourcePolicy } : {}),
        ...(extra?.notice ? { notice: extra.notice } : {}),
      };
      return issue(payload, { query: payload.pair, numeric: payload.price, envelope: { pair: payload.pair, price: payload.price } });
    },

    issueSignalReceipt(evaluation) {
      const payload: SignedSignalPayload = {
        receiptId: randomUUID(),
        endpoint: SIGNAL_ENDPOINT,
        asset: evaluation.asset,
        stance: evaluation.stance,
        status: evaluation.status,
        confidence: evaluation.confidence,
        confidenceSource: evaluation.confidenceSource,
        agreementCount: evaluation.agreementCount,
        totalVotes: evaluation.totalVotes,
        headlines: evaluation.headlines,
        feeds: evaluation.feeds,
        failedFeeds: evaluation.failedFeeds,
        votes: evaluation.votes,
        failedClassifiers: evaluation.failedClassifiers,
        timestamp: evaluation.evaluatedAt,
        chain: deps.chain,
        agentAccountId: deps.agentAccountId,
      };
      return issue(payload, {
        query: payload.asset,
        numeric: payload.confidence,
        envelope: { asset: payload.asset, stance: payload.stance, confidence: payload.confidence },
      });
    },

    attachPayment: (receiptId, payment) => store.attachPayment(receiptId, payment),
    get: (id) => store.getById(id),
    list: (filter) => store.list(filter),

    async verify(id, fetchHcsMessage) {
      const receipt = store.getById(id);
      if (!receipt) return undefined;
      const { payloadHashMatches, signatureValid } = await verifyAnswerSignature({
        payload: parseJson(receipt.payloadJson),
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
