import { createBalanceReader } from "../books/balance-reader.js";
import { createBooksService } from "../books/service.js";
import type { BooksService } from "../books/types.js";
import {
  countPostSeedTopUps,
  fetchAccountBalances,
  hashScanTopicUrl,
  hashScanTxUrl,
  mirrorTopicMessageUrl,
} from "../chains/hedera/client.js";
import { createHederaLedgerPublisher } from "../chains/hedera/hcs.js";
import { createOracle7PaidFetch, createOracle7Source } from "../chains/hedera/oracle7.js";
import type { AgentConfig } from "../config.js";
import { LedgerBatcher } from "../ledger/batcher.js";
import { type PaidPriceSource, fetchPriceSources } from "../quorum/sources.js";
import { LedgerStore } from "../storage/ledger-db.js";
import type { ReceiptsStore } from "../storage/receipts-db.js";
import type { SqliteSource } from "../storage/sqlite.js";
import type { Client } from "@hiero-ledger/sdk";

export type HederaBooks = { books: BooksService; batcher: LedgerBatcher; paidSource: PaidPriceSource };

export function createHederaBooks(input: {
  config: AgentConfig;
  hederaClient: Client;
  db: SqliteSource;
  receipts: ReceiptsStore;
  agentAccountId: string;
  agentPrivateKey: string;
  hcsLedgerTopicId: string;
}): HederaBooks {
  const { config, receipts, agentAccountId } = input;
  const ledger = new LedgerStore(input.db);
  const batcher = new LedgerBatcher({
    store: ledger,
    publisher: createHederaLedgerPublisher(input.hederaClient, input.hcsLedgerTopicId),
  });
  const balances = createBalanceReader({
    readAccount: () => fetchAccountBalances(config.mirrorUrl, agentAccountId, config.usdcTokenId),
    receipts,
    freeSources: fetchPriceSources,
    countTopUpsSinceSeed: config.seedTimestamp
      ? () => countPostSeedTopUps(config.mirrorUrl, agentAccountId, config.seedTimestamp ?? "", config.seedTxId)
      : undefined,
  });
  const books = createBooksService({
    ledger,
    receipts,
    batcher,
    balances,
    explorer: {
      txUrl: hashScanTxUrl,
      topicUrl: hashScanTopicUrl,
      mirrorMessageUrl: (topicId, sequence) => mirrorTopicMessageUrl(config.mirrorUrl, topicId, sequence),
    },
    builderAccounts: config.builderAccounts,
    initialBasePriceAtomic: config.priceUsdcAtomic,
    network: config.network,
    agentAccountId,
    hcsLedgerTopicId: input.hcsLedgerTopicId,
    seed: config.seedTxId
      ? { txId: config.seedTxId, amountHbar: config.seedAmountHbar ?? 0, timestamp: config.seedTimestamp ?? null }
      : undefined,
  });

  const { paidFetch, readTerms } = createOracle7PaidFetch({
    agentAccountId,
    agentPrivateKey: input.agentPrivateKey,
    network: config.network,
  });
  const paidSource = createOracle7Source({
    oracle7Url: config.oracle7Url,
    paidFetch,
    readTerms,
    isPaused: () => books.isPaidInputsPaused(),
    onCostPaid: (cost) => {
      const hbarPrice =
        cost.pair === "HBAR-USDC" && cost.observedPrice > 0
          ? Promise.resolve(cost.observedPrice)
          : balances.getHbarPriceUsd();
      hbarPrice
        .then((price) => books.recordOracle7Cost(cost, price))
        .catch((error: unknown) => console.error("could not record oracle7 cost:", error));
    },
  });
  return { books, batcher, paidSource };
}
