import type { MiddlewareHandler } from "hono";
import { createAgentApp } from "../app.js";
import { parseConfig } from "../config.js";
import { evaluatePriceQuorum } from "../quorum/engine.js";
import type { QuorumService } from "../quorum/service.js";
import type { ClassifierVote, FailedSignalSource } from "../signal/types.js";
import { createFixtureBooks } from "./books-fixture.js";
import { createFixtureSignalService } from "./signal-fixture.js";
import type { RawPriceSample, SupportedPair } from "../quorum/types.js";
import { type AnswerHcsEnvelope, createReceiptService } from "../receipts/service.js";
import { createEcdsaSigner } from "../signing/signer.js";
import { LedgerStore } from "../storage/ledger-db.js";
import { ReceiptsStore } from "../storage/receipts-db.js";
import { openSqlite } from "../storage/sqlite.js";

export const config = parseConfig({
  AGENT_ACCOUNT_ID: "0.0.1001",
  HCS_ANSWERS_TOPIC_ID: "0.0.2001",
  HCS_LEDGER_TOPIC_ID: "0.0.2002",
  SEED_TX_ID: "0.0.2-1796377005-271750865",
  SEED_AMOUNT_HBAR: "20",
});

export const PRIVATE_KEY = "11".repeat(32);
export const ORACLE_GROUP = "oracle7:0.0.1@5.5";

const sample = (source: string, value: number): RawPriceSample => ({
  source,
  value,
  fetchedAt: "2026-12-04T00:00:00.000Z",
  sourceHash: `0x${source}`,
});

export function build(
  options: {
    values?: number[];
    quoteValues?: number[];
    middleware?: MiddlewareHandler;
    balanceUsdc?: number;
    signalResults?: (ClassifierVote | FailedSignalSource)[];
  } = {},
) {
  const values = options.values ?? [0.1, 0.1001, 0.0999];
  const quoteValues = options.quoteValues ?? values;
  const published = new Map<number, AnswerHcsEnvelope>();
  const quorum: QuorumService = {
    async getEvaluation(pair: SupportedPair, toleranceBps: number) {
      return evaluatePriceQuorum({
        pair,
        samples: values.map((value, i) => ({ ...sample(`s${i}`, value), ...(i === 0 ? { costGroupId: ORACLE_GROUP } : {}) })),
        tolerancePct: toleranceBps / 10_000,
      });
    },
  };
  const db = openSqlite(":memory:");
  const ledger = new LedgerStore(db);
  const receiptStore = new ReceiptsStore(db);
  const quoteQuorum: QuorumService = {
    async getEvaluation(pair: SupportedPair, toleranceBps: number) {
      return evaluatePriceQuorum({
        pair,
        samples: quoteValues.map((value, i) => sample(`q${i}`, value)),
        tolerancePct: toleranceBps / 10_000,
      });
    },
  };
  const signal = createFixtureSignalService(options.signalResults);
  const receipts = createReceiptService({
    store: receiptStore,
    signer: createEcdsaSigner(PRIVATE_KEY),
    publisher: {
      async publishAnswer(envelope) {
        const sequenceNumber = published.size + 1;
        published.set(sequenceNumber, envelope);
        return { topicId: "0.0.2001", sequenceNumber, transactionId: `0.0.1001@1796400000.00000000${sequenceNumber}` };
      },
    },
    chain: "hedera:testnet",
    agentAccountId: "0.0.1001",
  });
  const books = createFixtureBooks({ ledger, receipts: receiptStore, balanceUsdc: options.balanceUsdc });
  const app = createAgentApp({
    config,
    quorum,
    quoteQuorum,
    signal,
    receipts,
    books,
    x402Middleware: options.middleware ?? (async (_c, next) => next()),
    fetchHcsMessage: async (_topic, sequence) => {
      const envelope = published.get(sequence);
      return envelope && { message: JSON.stringify(envelope), consensusTimestamp: "1796400001.000000000" };
    },
  });
  return { app, published, quorum, books };
}

export const get = async (app: ReturnType<typeof build>["app"], path: string) => {
  const response = await app.request(path);
  return { status: response.status, body: await response.json(), headers: response.headers };
};


export const PAYMENT_SETTLEMENT = Buffer.from(
  JSON.stringify({ success: true, transaction: "0.0.7162784@1796400000.123456789", payer: "0.0.9009", network: "hedera:testnet" }),
).toString("base64");

export const paid: MiddlewareHandler = async (c, next) => {
  await next();
  c.header("PAYMENT-RESPONSE", PAYMENT_SETTLEMENT);
};
