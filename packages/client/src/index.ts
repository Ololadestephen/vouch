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

export type VouchClientConfig = {
  baseUrl: string;
  fetch?: typeof globalThis.fetch;
};

export class VouchClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(config: VouchClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = config.fetch ?? globalThis.fetch;
  }

  priceUrl(pair: string): string {
    return `${this.baseUrl}/v1/price?pair=${encodeURIComponent(pair)}`;
  }

  receiptUrl(id: string): string {
    return `${this.baseUrl}/v1/receipt/${encodeURIComponent(id)}`;
  }

  getHealth(): Promise<HealthResponse> {
    return this.getJson<HealthResponse>(`${this.baseUrl}/health`);
  }

  getBooks(): Promise<BooksResponse> {
    return this.getJson<BooksResponse>(`${this.baseUrl}/v1/books`);
  }

  getPrice(pair: string): Promise<PriceResponse> {
    return this.getJson<PriceResponse>(this.priceUrl(pair));
  }

  getReceipt(id: string): Promise<ReceiptResponse> {
    return this.getJson<ReceiptResponse>(this.receiptUrl(id));
  }

  verifyReceipt(id: string): Promise<ReceiptVerifyResponse> {
    return this.getJson<ReceiptVerifyResponse>(`${this.receiptUrl(id)}/verify`);
  }

  private async getJson<T>(url: string): Promise<T> {
    const response = await this.fetchImpl(url);
    if (!response.ok) {
      throw new Error(`Vouch request to ${url} failed with HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }
}
