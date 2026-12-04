export type SupportedPair = "HBAR-USDC" | "BTC-USD";

export type PriceStatus = "AGREED" | "DISPUTED";

export type PriceSource = {
  source: string;
  value: number;
  fetchedAt: string;
  sourceHash: string;
  deviationPct: number;
  outlier: boolean;
};

export type FailedPriceSource = { source: string; error: string; fetchedAt: string };

export type HcsProof = {
  topicId: string;
  sequenceNumber: number;
  transactionId: string;
  hashScanTxUrl: string;
  hashScanTopicUrl: string;
  mirrorMessageUrl: string;
};

export type ReceiptResponse = {
  receiptId: string;
  endpoint: string;
  pair: SupportedPair;
  price: number;
  status: PriceStatus;
  spreadPct: number;
  tolerancePct: number;
  sources: PriceSource[];
  failedSources: FailedPriceSource[];
  timestamp: string;
  payloadHash: string;
  signature: string;
  signerAddress: string;
  chain: string;
  hcs: HcsProof | null;
  receiptUrl: string;
  createdAt?: string;
  payloadJson?: string;
  payment?: {
    paymentTxId: string;
    buyerAccountId: string | null;
    priceAtomic: string | null;
    asset: string | null;
    hashScanTxUrl: string;
  } | null;
};

export type SignalStance = "bullish" | "bearish" | "neutral";

export type SignalAsset = "HBAR" | "BTC";

export type SignalVote = {
  classifier: string;
  provider: "typesafe" | "nearai";
  model: string;
  stance: SignalStance;
  reason: string;
  probability: number | null;
  probabilities?: Partial<Record<SignalStance, number>>;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
  costGroupId?: string;
  evaluatedAt: string;
};

export type SignalHeadline = {
  feed: string;
  title: string;
  link: string;
  publishedAt: string | null;
  headlineHash: string;
};

export type SignalResponse = {
  receiptId: string;
  endpoint: "/v1/signal";
  asset: SignalAsset;
  stance: SignalStance;
  status: PriceStatus;
  confidence: number;
  confidenceSource: "jev" | "vote_ratio";
  agreementCount: number;
  totalVotes: number;
  headlines: SignalHeadline[];
  feeds: { feed: string; url: string; fetchedAt: string; sourceHash: string; itemCount: number }[];
  failedFeeds: FailedPriceSource[];
  votes: SignalVote[];
  failedClassifiers: FailedPriceSource[];
  timestamp: string;
  payloadHash: string;
  signature: string;
  signerAddress: string;
  chain: string;
  hcs: HcsProof | null;
  receiptUrl: string;
  priceAtomic: string;
  assetToken: string;
};

export type PriceResponse = ReceiptResponse & { priceAtomic: string; asset: string };

export type ReceiptVerifyResponse = {
  receiptId: string;
  valid: boolean;
  checks: { payloadHashMatches: boolean; signatureValid: boolean; hcsMessageMatches: boolean };
  hcsConsensusTimestamp: string | null;
  mirrorMessageUrl: string | null;
  hashScanTopicUrl: string | null;
};

export type HealthResponse = {
  status: "ok";
  milestone: string;
  network: string;
  supportedPairs: SupportedPair[];
  agentAccountId: string | null;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  hcsAnswersTopicId: string | null;
  hcsLedgerTopicId: string | null;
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
    topUpsSinceSeed: number;
  } | null;
  summary: {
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
    currentBasePriceUsdc: number;
    currentBasePriceAtomic: string;
    currentDisputedPriceUsdc: number;
    paidInputsPaused: boolean;
    balanceUsdc: number;
    balanceHbar: number;
    balanceTotalUsd: number;
    avgDailyCostUsd: number;
    runwayDays: number | null;
    avgMarginPerSaleUsd: number | null;
    avgMarginPct: number | null;
  };
  marginPerSale: {
    eventId: number;
    receiptId: string | null;
    timestamp: string;
    revenueUsd: number;
    allocatedCostUsd: number;
    marginUsd: number;
    marginPct: number;
    pair: string | null;
    status: string | null;
    buyerAccountId: string | null;
    isBuilder: boolean;
    paymentTxId: string | null;
    paymentHashScanUrl: string | null;
  }[];
  cumulativeSeries: {
    timestamp: string;
    outsideRevenueUsd: number;
    totalRevenueUsd: number;
    costsUsd: number;
    netOutsideProfitUsd: number;
  }[];
  pricingPolicy: {
    rule: string;
    currentBasePriceAtomic: string;
    paidInputsPaused: boolean;
    lastEvaluation: { action: string; reason: string; evaluatedAt: string } | null;
    recentChanges: {
      id: number;
      previousPriceAtomic: string;
      newPriceAtomic: string;
      runwayDays: number | null;
      reason: string;
      createdAt: string;
    }[];
  };
  entries: {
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
  }[];
};
