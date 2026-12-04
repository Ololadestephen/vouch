import { createBooksService } from "../books/service.js";
import type { BooksService } from "../books/types.js";
import { type HederaNetwork, hashScanTopicUrl, hashScanTxUrl } from "../chains/hedera/client.js";
import { LedgerBatcher } from "../ledger/batcher.js";
import type { LedgerStore } from "../storage/ledger-db.js";
import type { ReceiptsStore } from "../storage/receipts-db.js";

export function createFixtureBooks(input: {
  ledger: LedgerStore;
  receipts: ReceiptsStore;
  balanceUsdc?: number;
  network?: HederaNetwork;
  agentAccountId?: string;
  hcsLedgerTopicId?: string;
}): BooksService {
  const network = input.network ?? "hedera:testnet";
  return createBooksService({
    ledger: input.ledger,
    receipts: input.receipts,
    batcher: new LedgerBatcher({
      store: input.ledger,
      publisher: { publishBatch: async () => ({ topicId: "0.0.2002", sequenceNumber: 1, transactionId: "0.0.1001@3.3" }) },
    }),
    balances: {
      readBalances: async () => ({ balanceUsdc: input.balanceUsdc ?? 10, balanceHbar: 100 }),
      getHbarPriceUsd: async () => 0.048,
    },
    explorer: {
      txUrl: (txId) => hashScanTxUrl(txId, network),
      topicUrl: (id) => hashScanTopicUrl(id, network),
      mirrorMessageUrl: (topic, seq) => `https://mirror.test/${topic}/${seq}`,
    },
    builderAccounts: [],
    initialBasePriceAtomic: "5000",
    network,
    agentAccountId: input.agentAccountId ?? "0.0.1001",
    hcsLedgerTopicId: input.hcsLedgerTopicId ?? "0.0.2002",
    seed: { txId: "0.0.2-1796377005-271750865", amountHbar: 20, timestamp: "2026-12-04T09:36:51.849Z" },
  });
}
