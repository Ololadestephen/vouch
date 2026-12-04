import { createBalanceReader } from "../books/balance-reader.js";
import { createBooksService } from "../books/service.js";
import type { BooksService } from "../books/types.js";
import {
  type HederaNetwork,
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

export type NetworkBooksInput = {
  network: HederaNetwork;
  mirrorUrl: string;
  usdcTokenId: string;
  builderAccounts: string[];
  priceUsdcAtomic: string;
  seed: { txId?: string; amountHbar?: number; timestamp?: string };
  hederaClient: Client;
  db: SqliteSource;
  receipts: ReceiptsStore;
  agentAccountId: string;
  hcsLedgerTopicId: string;
};

export function createNetworkBooks(input: NetworkBooksInput): {
  books: BooksService;
  batcher: LedgerBatcher;
  balances: ReturnType<typeof createBalanceReader>;
} {
  const { network, mirrorUrl, receipts, agentAccountId } = input;
  const ledger = new LedgerStore(input.db);
  const batcher = new LedgerBatcher({
    store: ledger,
    publisher: createHederaLedgerPublisher(input.hederaClient, input.hcsLedgerTopicId, network),
  });
  const balances = createBalanceReader({
    readAccount: () => fetchAccountBalances(mirrorUrl, agentAccountId, input.usdcTokenId),
    receipts,
    freeSources: fetchPriceSources,
    countTopUpsSinceSeed: input.seed.timestamp
      ? () => countPostSeedTopUps(mirrorUrl, agentAccountId, input.seed.timestamp ?? "", input.seed.txId)
      : undefined,
  });
  const books = createBooksService({
    ledger,
    receipts,
    batcher,
    balances,
    explorer: {
      txUrl: (txId) => hashScanTxUrl(txId, network),
      topicUrl: (topicId) => hashScanTopicUrl(topicId, network),
      mirrorMessageUrl: (topicId, sequence) => mirrorTopicMessageUrl(mirrorUrl, topicId, sequence),
    },
    builderAccounts: input.builderAccounts,
    initialBasePriceAtomic: input.priceUsdcAtomic,
    network,
    agentAccountId,
    hcsLedgerTopicId: input.hcsLedgerTopicId,
    seed: input.seed.txId
      ? { txId: input.seed.txId, amountHbar: input.seed.amountHbar ?? 0, timestamp: input.seed.timestamp ?? null }
      : undefined,
  });
  return { books, batcher, balances };
}

export function createHederaBooks(input: {
  config: AgentConfig;
  hederaClient: Client;
  db: SqliteSource;
  receipts: ReceiptsStore;
  agentAccountId: string;
  agentPrivateKey: string;
  hcsLedgerTopicId: string;
}): HederaBooks {
  const { config, agentAccountId } = input;
  const { books, batcher, balances } = createNetworkBooks({
    network: config.network,
    mirrorUrl: config.mirrorUrl,
    usdcTokenId: config.usdcTokenId,
    builderAccounts: config.builderAccounts,
    priceUsdcAtomic: config.priceUsdcAtomic,
    seed: { txId: config.seedTxId, amountHbar: config.seedAmountHbar, timestamp: config.seedTimestamp },
    hederaClient: input.hederaClient,
    db: input.db,
    receipts: input.receipts,
    agentAccountId,
    hcsLedgerTopicId: input.hcsLedgerTopicId,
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
