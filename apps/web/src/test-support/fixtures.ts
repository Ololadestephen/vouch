import type { ReceiptRow } from "../lib/api";
import type { Books, LedgerEntry, MarginRow, SeriesPoint } from "../lib/books-types";
import type { Identity } from "../lib/identity-types";
import type { ReceiptDetail } from "../lib/receipt-types";
import type { TachiBooks } from "../lib/tachi-types";
import type { NetworkTrackRecord, TrackRecordExample, TrackRecordResponse } from "../lib/track-record-types";

export const series: SeriesPoint[] = [
  { timestamp: "2026-12-04T10:00:00.000Z", outsideRevenueUsd: 0, totalRevenueUsd: 0, costsUsd: 0, netOutsideProfitUsd: 0 },
  { timestamp: "2026-12-05T10:00:00.000Z", outsideRevenueUsd: 0.2, totalRevenueUsd: 0.25, costsUsd: 0.05, netOutsideProfitUsd: 0.15 },
  { timestamp: "2026-12-06T10:00:00.000Z", outsideRevenueUsd: 0.5, totalRevenueUsd: 0.55, costsUsd: 0.07, netOutsideProfitUsd: 0.43 },
];

export const ledgerEntries: LedgerEntry[] = [
  {
    id: 2, timestamp: "2026-12-06T09:26:00.000Z", type: "revenue", category: "x402_sale", counterparty: "0.0.11744463", isBuilder: false,
    amountUsd: 0.003, amountAtomic: "3000", asset: "USDC", memo: "x402 sale HBAR-USDC", receiptId: "r1",
    txId: "0.0.1@1.2", hashScanTxUrl: "https://hashscan.io/testnet/transaction/0.0.1-1-2", hcsSequenceNumber: 129,
    hcsTransactionId: "0.0.9@3.4", hcsHashScanTxUrl: "https://hashscan.io/testnet/transaction/0.0.9-3-4", hcsMirrorMessageUrl: "https://mirror.test/129",
  },
  {
    id: 1, timestamp: "2026-12-06T09:25:00.000Z", type: "fee", category: "hcs_fee", counterparty: "0.0.98", isBuilder: true,
    amountUsd: 0.0001, amountAtomic: "100", asset: "USD", memo: "HCS answers topic submit fee", receiptId: null,
    txId: null, hashScanTxUrl: null, hcsSequenceNumber: null, hcsTransactionId: null, hcsHashScanTxUrl: null, hcsMirrorMessageUrl: null,
  },
];

export const marginRows: MarginRow[] = [
  {
    receiptId: "r1", timestamp: "2026-12-06T09:26:00.000Z", pair: "HBAR-USDC", status: "AGREED", buyerAccountId: "0.0.11744463", isBuilder: false,
    revenueUsd: 0.003, allocatedCostUsd: 0.0004, marginUsd: 0.0026, marginPct: 0.866, paymentTxId: "0.0.1@1.2",
    paymentHashScanUrl: "https://hashscan.io/testnet/transaction/0.0.1-1-2",
  },
  {
    receiptId: null, timestamp: "2026-12-05T09:26:00.000Z", pair: null, status: null, buyerAccountId: null, isBuilder: true,
    revenueUsd: 0.005, allocatedCostUsd: 0.001, marginUsd: 0.004, marginPct: 0.8, paymentTxId: null, paymentHashScanUrl: null,
  },
];

export const books: Books = {
  seed: { txId: "0.0.1@1.2", amountHbar: 20, timestamp: "2026-12-04T09:00:00.000Z", hashScanTxUrl: "https://hashscan.io/testnet/transaction/seed", topUpsSinceSeed: 0 },
  summary: {
    outsideRevenueUsd: 0.5, builderRevenueUsd: 0.05, totalRevenueUsd: 0.55, totalCostsUsd: 0.07, netOutsideProfitUsd: 0.4717, netTotalProfitUsd: 0.48,
    paidCallsTotal: 150, outsideCallsCount: 140, builderCallsCount: 10, uniqueOutsidePayers: 15, agreementRate: 0.86, runwayDays: 38.46,
    currentBasePriceAtomic: "3000", currentBasePriceUsdc: 0.003, currentDisputedPriceUsdc: 0.0015, paidInputsPaused: false,
    balanceUsdc: 1.2, balanceHbar: 15.5, balanceTotalUsd: 1.9, avgDailyCostUsd: 0.03, avgMarginPerSaleUsd: 0.0026, avgMarginPct: 0.87,
  },
  marginPerSale: marginRows,
  cumulativeSeries: series,
  pricingPolicy: {
    rule: "Raise base price 20% when runway drops under 7 days.",
    currentBasePriceAtomic: "3000",
    paidInputsPaused: false,
    recentChanges: [1, 2, 3, 4, 5].map((id) => ({
      id, previousPriceAtomic: "4000", newPriceAtomic: "3200", runwayDays: id === 1 ? null : 782.1, reason: `reason ${id}`, createdAt: "2026-12-04T11:00:00.000Z",
    })),
    lastEvaluation: { action: "hold", reason: "no outside sale", evaluatedAt: "2026-12-06T08:00:00.000Z" },
  },
  entries: ledgerEntries,
  hcsLedgerTopicId: "0.0.11726426",
  hcsLedgerTopicUrl: "https://hashscan.io/testnet/topic/0.0.11726426",
};

const payment = { buyerAccountId: "0.0.11744463", priceAtomic: "3000", hashScanTxUrl: "https://hashscan.io/testnet/transaction/pay1" };

export const priceRow: ReceiptRow = {
  receiptId: "price-1", endpoint: "/v1/price", pair: "HBAR-USDC", price: 0.04885, status: "AGREED", createdAt: "2026-12-06T09:26:14.000Z", payment,
  sources: [
    { source: "okx", value: 0.04885, deviationPct: 0.001, outlier: false },
    { source: "kraken", value: 0.0495, deviationPct: 0.02, outlier: true },
  ],
  failedSources: [{ source: "saucerswap" }],
};

export const signalRow: ReceiptRow = {
  receiptId: "signal-1", endpoint: "/v1/signal", asset: "HBAR", stance: "neutral", confidence: 0.94, status: "DISPUTED", createdAt: "2026-12-06T09:20:00.000Z", payment: null,
  votes: [{ classifier: "typesafe-jev", stance: "neutral" }, { classifier: "nearai-a", stance: "bullish" }],
  failedClassifiers: [],
};

const example = (id: string, seq: number, status: "AGREED" | "DISPUTED"): TrackRecordExample => ({
  receiptId: id, endpoint: "/v1/price", query: "HBAR-USDC", status, createdAt: "2026-12-06T09:00:00.000Z", receiptUrl: `https://agent.test/v1/receipt/${id}`,
  hcsSequenceNumber: seq, hcsTransactionId: "0.0.9@1.1", hcsHashScanTxUrl: "https://hashscan.io/x", hcsMirrorMessageUrl: `https://mirror.test/messages/${seq}`,
});

export const networkRecord = (network: "hedera:testnet" | "hedera:mainnet", over: Partial<NetworkTrackRecord> = {}): NetworkTrackRecord => ({
  network, hcsAnswersTopicId: "0.0.5", hcsAnswersTopicUrl: "https://hashscan.io/topic/0.0.5", hcsMirrorMessagesUrl: "https://mirror.test/topics/0.0.5/messages",
  totalAnswers: 10, priceAnswers: 7, signalAnswers: 3, agreedCount: 8, disputedCount: 2, agreedRate: 0.8, disputedRate: 0.2,
  agreedExamples: [example("a1", 4, "AGREED")], disputedExamples: [example("d1", 9, "DISPUTED")],
  totalOutliersCaught: 3, totalSourceFailuresCaught: 11,
  outliersBySource: [
    { source: "kraken", samplesSeen: 10, outliersCaught: 2, outlierRate: 0.2, failuresCaught: 1, examples: [example("o1", 6, "AGREED")] },
    { source: "coinbase", samplesSeen: 8, outliersCaught: 0, outlierRate: 0, failuresCaught: 3, examples: [] },
  ],
  signalVoteSplits: [
    { bucket: "3/3", label: "Unanimous (3 of 3)", count: 2, share: 0.667, examples: [example("s1", 8, "AGREED")] },
    { bucket: "2/3", label: "Majority", count: 1, share: 0.333, examples: [] },
  ],
  firstHcsSequence: 1, lastHcsSequence: 10, firstAnswerAt: "2026-12-04T10:00:00.000Z", lastAnswerAt: "2026-12-06T09:00:00.000Z",
  firstAnswerHcsUrl: "https://mirror.test/messages/1", lastAnswerHcsUrl: "https://mirror.test/messages/10",
  uptimeSinceLaunch: { launchedAt: "2026-12-04T10:00:00.000Z", elapsedHours: 47.5, activeHours: 20, hcsSequenceRange: "#1-#10", hcsTopicUrl: "https://hashscan.io/topic/0.0.5" },
  ...over,
});

export const trackRecord: TrackRecordResponse = {
  generatedAt: "2026-12-06T10:00:00.000Z",
  testnet: networkRecord("hedera:testnet"),
  mainnet: networkRecord("hedera:mainnet", { totalAnswers: 7, hcsAnswersTopicId: "0.0.10976865" }),
};

const hcs = {
  topicId: "0.0.11726423", sequenceNumber: 12, transactionId: "0.0.1@1.1", hashScanTxUrl: "https://hashscan.io/testnet/transaction/hcs12",
  hashScanTopicUrl: "https://hashscan.io/testnet/topic/0.0.11726423", mirrorMessageUrl: "https://mirror.test/messages/12",
};

export const priceReceipt: ReceiptDetail = {
  receiptId: "price-1", endpoint: "/v1/price", status: "AGREED", chain: "hedera:testnet", timestamp: "2026-12-04T14:09:00.000Z", createdAt: "2026-12-04T14:09:00.000Z",
  payloadHash: "0x951241aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa02b150", signature: "0x42c215bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb6ecc1b",
  signerAddress: "0x17a3bed8ba42065714abd54634c8682b59e35a45", payloadJson: "{}", pair: "HBAR-USDC", price: 0.04835, spreadPct: 0.00207, tolerancePct: 0.005,
  sources: [
    { source: "okx", value: 0.04839, fetchedAt: "2026-12-04T14:09:00.000Z", sourceHash: "0xa5c1b70000000000000000000000000003d74f", deviationPct: 0.00078, outlier: false },
    { source: "kraken", value: 0.05, fetchedAt: "2026-12-04T14:09:01.000Z", sourceHash: "0x96d7620000000000000000000000000074bb93", deviationPct: 0.034, outlier: true },
  ],
  failedSources: [{ source: "saucerswap", error: "timeout", fetchedAt: "2026-12-04T14:09:02.000Z" }],
  hcs, payment: { paymentTxId: "0.0.7162784@1.2", buyerAccountId: "0.0.11726409", priceAtomic: "5000", hashScanTxUrl: "https://hashscan.io/testnet/transaction/pay" },
};

export const mainnetReceipt: ReceiptDetail = {
  ...priceReceipt, receiptId: "main-1", chain: "hedera:mainnet", notice: "Hedera mainnet uses the 4 free sources (oracle7.lien.eth is testnet-only)",
  hcs: { ...hcs, hashScanTopicUrl: "https://hashscan.io/mainnet/topic/0.0.10976865", topicId: "0.0.10976865" },
};

export const signalReceipt: ReceiptDetail = {
  receiptId: "signal-1", endpoint: "/v1/signal", status: "AGREED", chain: "hedera:testnet", timestamp: "2026-12-04T14:40:00.000Z", createdAt: "2026-12-04T14:40:00.000Z",
  payloadHash: "0x1111111111111111111111111111111111111111111111111111111111111111", signature: "0x2222222222222222222222222222222222222222222222222222",
  signerAddress: "0x17a3bed8ba42065714abd54634c8682b59e35a45", payloadJson: "{}", asset: "HBAR", stance: "neutral", confidence: 0.72, confidenceSource: "jev",
  agreementCount: 3, totalVotes: 3,
  votes: [
    { classifier: "typesafe-jev", provider: "typesafe", model: "jev-1.14.0", stance: "neutral", reason: "TypeSafe Jev: neutral", probability: 0.72, usage: { inputTokens: 675, outputTokens: 41 }, costUsd: 0.000028 },
    { classifier: "nearai-a", provider: "nearai", model: "Qwen", stance: "neutral", reason: "Informational", probability: null, usage: { inputTokens: 368, outputTokens: 41 }, costUsd: 0.00007 },
  ],
  headlines: [{ feed: "google-news", title: "HBAR news", link: "https://news.test/a", publishedAt: "2026-12-04T10:00:00.000Z", headlineHash: "0xabcdef0000000000000000000000000000000000000000000000000000123456" }],
  feeds: [{ feed: "google-news", url: "https://news.test", sourceHash: "0xfeed000000000000000000000000000000000000000000000000000000000001", itemCount: 10 }],
  failedClassifiers: [], hcs: null, payment: null,
};

export const tachi: TachiBooks = {
  configured: true, network: "signet", chainId: 1413695561, rpcUrl: "https://rpc.test", explorerBase: "https://explorer.test", tokenAddress: "0xtoken", billingAddress: "0xbilling",
  payeeAddress: "0xpayee",
  summary: { totalChargesCount: 2, totalTestTokensAtomic: "0", capRejectionsCount: 0, uniqueBuyers: 1 },
  buyers: [],
  entries: [
    { id: 1, timestamp: "2026-12-04T15:56:00.000Z", kind: "charge", endpoint: "/v1/price", query: "BTC-USD", challengeId: "c1", buyerAddress: "0x5342ba00000000000000000000000000000809246", amountAtomic: "5000", receiptHash: "0x8a0d1c00000000000000000000000000000000000000000000000000000e6b9", txHash: "0xtx", explorerTxUrl: "https://explorer.test/tx/0xtx", reason: null },
  ],
};

export const identity: Identity = {
  mainnet: {
    network: "hedera:mainnet", agentAccountId: "0.0.10976861", usdcTokenId: "0.0.456858", hcsAnswersTopicId: "0.0.10976865", hcsLedgerTopicId: "0.0.10976867",
    facilitator: "https://api.blocky402.com", mirrorUrl: "https://mainnet.mirrornode.hedera.com", priceSources: "4 free", booksUrl: "https://agent.test/v1/books?network=mainnet",
  },
  hedera: { network: "hedera:testnet", accountId: "0.0.11726403", evmAddress: "0x17a3", hashScanAccountUrl: "https://hashscan.io/testnet/account/0.0.11726403", hcsAnswersTopicId: "0.0.11726423", hcsLedgerTopicId: "0.0.11726426" },
  erc8004: { agentId: "248", agentRegistry: "eip155:296:0x8004", contractId: "0.0.7919997", registrationUrl: "https://agent.test/.well-known/erc8004.json", registerTxHash: "0x99", hashScanTxUrl: "https://hashscan.io/testnet/transaction/0x99" },
  hcs14: { uaid: "uaid:aid:TEST;uid=vouch", registryUrl: "https://hol.org/registry/agent/x" },
  ens: {
    ensName: "vouch.eth", resolved: true, resolverAddress: "0x63fa00000000000000000000000000000000004e52", ethAddress: "0x17a3", ensip25Key: "agent-registration[0x01][248]", ensip25Verified: true,
    textRecords: {
      "agent-registration[0x01][248]": "1", "agent-context": "# Vouch\nline", "agent-endpoint[a2a]": "https://agent.test/a2a", "agent-endpoint[ucp]": "https://agent.test/ucp", "agent-endpoint[web]": "https://web.test",
    },
    ensip31Raw: "0xabcd", eacDelegatedToAgent: true, explorerUrl: "https://sepolia.explorer.ens.domains/name/vouch.eth", appUrl: "https://sepolia.app.ens.domains/vouch.eth",
    ensip31Decoded: [
      { version: 1, chainType: 0, chainId: "296", address: "0x0000000000000000000000000000000000068cda" },
      { version: 1, chainType: 0, chainId: "296", address: null },
      { version: 1, chainType: 0, chainId: "295", address: "0x000000000000000000000000000000000006f89a" },
    ],
  },
  directories: [{ name: "Blocky402 Bazaar", url: "https://api.testnet.blocky402.com/discovery/resources", resources: ["https://agent.test/v1/price"] }, { name: "Hashgraph Online Registry Broker", url: "https://hol.org/x", uaid: "uaid:aid:TEST" }],
};
