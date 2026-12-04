export type BooksSummary = {
  outsideRevenueUsd: number;
  builderRevenueUsd: number;
  totalRevenueUsd: number;
  totalCostsUsd: number;
  netOutsideProfitUsd: number;
  netTotalProfitUsd: number;
  paidCallsTotal: number;
  outsideCallsCount: number;
  builderCallsCount: number;
  uniqueOutsidePayers: number;
  agreementRate: number | null;
  runwayDays: number | null;
  currentBasePriceAtomic: string;
  currentBasePriceUsdc: number;
  currentDisputedPriceUsdc: number;
  paidInputsPaused: boolean;
  balanceUsdc: number;
  balanceHbar: number;
  balanceTotalUsd: number;
  avgDailyCostUsd: number;
  avgMarginPerSaleUsd: number | null;
  avgMarginPct: number | null;
};

export type MarginRow = {
  receiptId: string | null;
  timestamp: string;
  pair: string | null;
  status: string | null;
  buyerAccountId: string | null;
  isBuilder: boolean;
  revenueUsd: number;
  allocatedCostUsd: number;
  marginUsd: number;
  marginPct: number;
  paymentTxId: string | null;
  paymentHashScanUrl: string | null;
};

export type SeriesPoint = {
  timestamp: string;
  outsideRevenueUsd: number;
  totalRevenueUsd: number;
  costsUsd: number;
  netOutsideProfitUsd: number;
};

export type PriceChange = {
  id: number;
  previousPriceAtomic: string;
  newPriceAtomic: string;
  runwayDays: number | null;
  reason: string;
  createdAt: string;
};

export type LedgerEntry = {
  id: number;
  timestamp: string;
  type: "revenue" | "cost" | "fee";
  category: string;
  counterparty: string;
  isBuilder: boolean;
  amountUsd: number;
  amountAtomic: string;
  asset: string;
  memo: string;
  receiptId: string | null;
  txId: string | null;
  hashScanTxUrl: string | null;
  hcsSequenceNumber: number | null;
  hcsTransactionId: string | null;
  hcsHashScanTxUrl: string | null;
  hcsMirrorMessageUrl: string | null;
};

export type Books = {
  seed: { txId: string; amountHbar: number; timestamp: string | null; hashScanTxUrl: string; topUpsSinceSeed: number | null } | null;
  summary: BooksSummary;
  marginPerSale: MarginRow[];
  cumulativeSeries: SeriesPoint[];
  pricingPolicy: {
    rule: string;
    currentBasePriceAtomic: string;
    paidInputsPaused: boolean;
    recentChanges: PriceChange[];
    lastEvaluation: { action: string; reason: string; evaluatedAt: string } | null;
  };
  entries: LedgerEntry[];
  hcsLedgerTopicId: string;
  hcsLedgerTopicUrl: string;
};
