import type { MiddlewareHandler } from "hono";
import { createAgentApp } from "../app.js";
import { parseConfig } from "../config.js";
import type { ClassifierVote, FailedSignalSource } from "../signal/types.js";
import type { HederaRail } from "../wiring/rail.js";
import type { TachiRouteDeps } from "../chains/tachi/middleware.js";
import type { EnsResolver } from "../identity/service.js";
import { createFixtureBooks } from "./books-fixture.js";
import { ORACLE_GROUP, createFixtureQuorums } from "./quorum-fixture.js";
import { createFixtureSignalService } from "./signal-fixture.js";
import { type AnswerHcsEnvelope, createReceiptService } from "../receipts/service.js";
import { createEcdsaSigner } from "../signing/signer.js";
import { LedgerStore } from "../storage/ledger-db.js";
import { ReceiptsStore } from "../storage/receipts-db.js";
import { openSqlite } from "../storage/sqlite.js";

const BASE_ENV = {
  AGENT_ACCOUNT_ID: "0.0.1001",
  HCS_ANSWERS_TOPIC_ID: "0.0.2001",
  HCS_LEDGER_TOPIC_ID: "0.0.2002",
  SEED_TX_ID: "0.0.2-1796377005-271750865",
  SEED_AMOUNT_HBAR: "20",
};

export const config = parseConfig(BASE_ENV);

export const PRIVATE_KEY = "11".repeat(32);
export { ORACLE_GROUP };

export function build(
  options: {
    values?: number[];
    quoteValues?: number[];
    middleware?: MiddlewareHandler;
    balanceUsdc?: number;
    signalResults?: (ClassifierVote | FailedSignalSource)[];
    resolveEns?: EnsResolver;
    tachi?: TachiRouteDeps;
    mainnet?: HederaRail;
    env?: Record<string, string>;
  } = {},
) {
  const values = options.values ?? [0.1, 0.1001, 0.0999];
  const quoteValues = options.quoteValues ?? values;
  const published = new Map<number, AnswerHcsEnvelope>();
  const { quorum, quoteQuorum } = createFixtureQuorums(values, quoteValues);
  const db = openSqlite(":memory:");
  const ledger = new LedgerStore(db);
  const receiptStore = new ReceiptsStore(db);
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
    config: options.env ? parseConfig({ ...BASE_ENV, ...options.env }) : config,
    quorum,
    quoteQuorum,
    signal,
    receipts,
    books,
    resolveEns: options.resolveEns,
    tachi: options.tachi,
    mainnet: options.mainnet,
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
