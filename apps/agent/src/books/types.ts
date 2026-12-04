import type { FlushResult, LedgerBatcher } from "../ledger/batcher.js";
import type { BooksMetrics, MarginRow } from "../ledger/math.js";
import type { AdaptivePriceDecision } from "../pricing/adaptive.js";
import type { LedgerEvent, LedgerStore, PriceChangeRecord } from "../storage/ledger-db.js";
import type { ReceiptsStore } from "../storage/receipts-db.js";
import type { Oracle7CostEvent } from "../chains/hedera/oracle7.js";
import type { ClassifierCostEvent } from "../signal/classifiers/types.js";

export type BalanceReader = {
  readBalances(): Promise<{ balanceUsdc: number; balanceHbar: number }>;
  getHbarPriceUsd(): Promise<number>;
  countTopUpsSinceSeed?: () => Promise<number | null>;
};

export type ExplorerLinks = {
  txUrl(transactionId: string): string;
  topicUrl(topicId: string): string;
  mirrorMessageUrl(topicId: string, sequenceNumber: number): string;
};

export type SeedConfig = { txId: string; amountHbar: number; timestamp: string | null };

export type BooksServiceDeps = {
  ledger: LedgerStore;
  receipts: ReceiptsStore;
  batcher: LedgerBatcher;
  balances: BalanceReader;
  explorer: ExplorerLinks;
  builderAccounts: string[];
  initialBasePriceAtomic: string;
  network: string;
  agentAccountId: string;
  hcsLedgerTopicId: string;
  seed?: SeedConfig;
  pricingWindowMs?: number;
  now?: () => number;
};

export type SaleInput = {
  receiptId: string;
  label: string;
  buyerAccountId: string | null;
  priceAtomic: string;
  asset: string;
  paymentTxId: string;
  timestamp?: string;
};

export type BooksResponse = {
  network: string;
  agentAccountId: string;
  hcsLedgerTopicId: string;
  hcsLedgerTopicUrl: string;
  seed: {
    txId: string;
    amountHbar: number;
    amountUsdAtCheck: number;
    timestamp: string | null;
    hashScanTxUrl: string;
    topUpsSinceSeed: number | null;
  } | null;
  summary: Omit<BooksMetrics, "marginPerSale" | "cumulativeSeries"> & {
    paidCallsTotal: number;
    outsideCallsCount: number;
    builderCallsCount: number;
    currentBasePriceUsdc: number;
    currentBasePriceAtomic: string;
    currentDisputedPriceUsdc: number;
    paidInputsPaused: boolean;
    balanceUsdc: number;
    balanceHbar: number;
  };
  marginPerSale: (MarginRow & {
    pair: string | null;
    status: string | null;
    buyerAccountId: string | null;
    isBuilder: boolean;
    paymentTxId: string | null;
    paymentHashScanUrl: string | null;
  })[];
  cumulativeSeries: BooksMetrics["cumulativeSeries"];
  pricingPolicy: {
    rule: string;
    currentBasePriceAtomic: string;
    paidInputsPaused: boolean;
    recentChanges: PriceChangeRecord[];
    lastEvaluation: { action: string; reason: string; evaluatedAt: string } | null;
  };
  entries: (LedgerEvent & {
    hashScanTxUrl: string | null;
    hcsSequenceNumber: number | null;
    hcsTransactionId: string | null;
    hcsHashScanTxUrl: string | null;
    hcsMirrorMessageUrl: string | null;
  })[];
};

export type BooksService = {
  getCurrentBasePriceAtomic(): string;
  isPaidInputsPaused(): boolean;
  recordSaleRevenue(input: SaleInput): LedgerEvent;
  recordHcsAnswerFee(input: { receiptId: string; txId: string; timestamp?: string }): LedgerEvent;
  recordOracle7Cost(cost: Oracle7CostEvent, hbarPriceUsd: number): LedgerEvent;
  recordClassifierCost(cost: ClassifierCostEvent): LedgerEvent;
  linkReceiptCostGroups(receiptId: string, sources: { costGroupId?: string }[]): void;
  evaluatePricing(): Promise<AdaptivePriceDecision>;
  startPricingLoop(intervalMs?: number): void;
  stopPricingLoop(): void;
  flushLedger(): Promise<FlushResult | null>;
  getBooks(): Promise<BooksResponse>;
  getCsv(): string;
};
