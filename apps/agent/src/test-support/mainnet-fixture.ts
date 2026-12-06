import { createReceiptView } from "../receipt-view.js";
import { type AnswerHcsEnvelope, createReceiptService } from "../receipts/service.js";
import { createEcdsaSigner } from "../signing/signer.js";
import { createSignalService } from "../signal/service.js";
import type { ClassifierVote } from "../signal/types.js";
import { LedgerStore } from "../storage/ledger-db.js";
import { ReceiptsStore } from "../storage/receipts-db.js";
import { openSqlite } from "../storage/sqlite.js";
import { MAINNET_PRICE_NOTICE, type HederaRail } from "../wiring/rail.js";
import { createFixtureBooks } from "./books-fixture.js";
import { createFixtureQuorums } from "./quorum-fixture.js";
import { SIGNAL_HEADLINE, signalVote } from "./signal-fixture.js";

export const MAINNET_MIRROR = "https://mainnet.mirror.test";
export const MAINNET_PRIVATE_KEY = "22".repeat(32);

export function createFixtureMainnetRail(options: { values?: number[]; votes?: ClassifierVote[] } = {}) {
  const values = options.values ?? [0.2, 0.2001, 0.1999, 0.2002];
  const published = new Map<number, AnswerHcsEnvelope>();
  const db = openSqlite(":memory:");
  const store = new ReceiptsStore(db);
  const books = createFixtureBooks({
    ledger: new LedgerStore(db),
    receipts: store,
    network: "hedera:mainnet",
    agentAccountId: "0.0.5001",
    hcsLedgerTopicId: "0.0.3002",
  });
  const receipts = createReceiptService({
    store,
    signer: createEcdsaSigner(MAINNET_PRIVATE_KEY),
    publisher: {
      async publishAnswer(envelope) {
        const sequenceNumber = published.size + 1;
        published.set(sequenceNumber, envelope);
        return { topicId: "0.0.3001", sequenceNumber, transactionId: `0.0.5001@1796500000.00000000${sequenceNumber}` };
      },
    },
    chain: "hedera:mainnet",
    agentAccountId: "0.0.5001",
  });
  const votes = options.votes ?? [signalVote("jev", "bullish", { probability: 0.8 }), signalVote("qwen", "bullish"), signalVote("glm", "neutral")];
  const classifiers = votes.map((vote) => ({
    name: vote.classifier,
    classify: async () => {
      books.recordClassifierCost({
        costGroupId: vote.costGroupId ?? `${vote.classifier}:mainnet`,
        provider: vote.provider,
        category: vote.provider === "typesafe" ? "jev_classify" : "nearai_classify",
        counterparty: vote.provider === "typesafe" ? "api.typesafe.ai" : "cloud-api.near.ai",
        model: vote.model,
        asset: "HBAR",
        usage: vote.usage,
        costUsd: vote.costUsd,
        timestamp: vote.evaluatedAt,
      });
      return vote;
    },
  }));
  const { quoteQuorum } = createFixtureQuorums(values, values);
  const rail: HederaRail = {
    network: "hedera:mainnet",
    agentAccountId: "0.0.5001",
    hcsAnswersTopicId: "0.0.3001",
    usdcTokenId: "0.0.456858",
    mirrorUrl: MAINNET_MIRROR,
    quorum: quoteQuorum,
    quoteQuorum,
    signal: createSignalService({
      classifiers,
      fetchFeeds: async () => ({ headlines: [SIGNAL_HEADLINE], feeds: [], failedFeeds: [] }),
    }),
    receipts,
    books,
    view: createReceiptView({ mirrorUrl: MAINNET_MIRROR, publicBaseUrl: "http://localhost:4021" }, "hedera:mainnet"),
    fetchHcsMessage: async (_topic, sequence) => {
      const envelope = published.get(sequence);
      return envelope && { message: JSON.stringify(envelope), consensusTimestamp: "1796500001.000000000" };
    },
    priceNotice: MAINNET_PRICE_NOTICE,
    close: () => undefined,
  };
  return { rail, published };
}
