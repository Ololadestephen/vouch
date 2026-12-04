export type SourceRow = {
  source: string;
  value: number;
  fetchedAt: string;
  sourceHash: string;
  deviationPct: number;
  outlier: boolean;
};

export type FailedRow = { source: string; error: string; fetchedAt: string };

export type VoteRow = {
  classifier: string;
  provider: string;
  model: string;
  stance: string;
  reason: string;
  probability: number | null;
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
};

export type HeadlineRow = { feed: string; title: string; link: string; publishedAt: string | null; headlineHash: string };

export type FeedRow = { feed: string; url: string; sourceHash: string; itemCount: number };

export type ReceiptDetail = {
  receiptId: string;
  endpoint: string;
  status: "AGREED" | "DISPUTED";
  chain: string;
  timestamp: string;
  createdAt: string;
  payloadHash: `0x${string}`;
  signature: `0x${string}`;
  signerAddress: `0x${string}`;
  payloadJson: string;
  pair?: string;
  sourcePolicy?: string;
  notice?: string;
  price?: number;
  spreadPct?: number;
  tolerancePct?: number;
  sources?: SourceRow[];
  failedSources?: FailedRow[];
  asset?: string;
  stance?: string;
  confidence?: number;
  confidenceSource?: string;
  agreementCount?: number;
  totalVotes?: number;
  headlines?: HeadlineRow[];
  feeds?: FeedRow[];
  failedFeeds?: FailedRow[];
  votes?: VoteRow[];
  failedClassifiers?: FailedRow[];
  hcs: {
    topicId: string;
    sequenceNumber: number;
    transactionId: string;
    hashScanTxUrl: string;
    hashScanTopicUrl: string;
    mirrorMessageUrl: string;
  } | null;
  payment: {
    paymentTxId: string;
    buyerAccountId: string | null;
    priceAtomic: string | null;
    hashScanTxUrl: string;
  } | null;
};
