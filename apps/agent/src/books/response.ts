import { type BooksMetrics, atomicUsdcToUsd } from "../ledger/math.js";
import { PRICING_POLICY_DESCRIPTION } from "../pricing/adaptive.js";
import { quotePriceAtomic } from "../pricing/pricing.js";
import type { LedgerEvent, PriceChangeRecord } from "../storage/ledger-db.js";
import type { StoredReceipt } from "../storage/receipts-db.js";
import type { BooksResponse, BooksServiceDeps } from "./types.js";

export type BooksResponseInput = {
  deps: Pick<BooksServiceDeps, "network" | "agentAccountId" | "hcsLedgerTopicId" | "seed" | "explorer">;
  snapshot: { balanceUsdc: number; balanceHbar: number; hbarPriceUsd: number; topUpsSinceSeed: number | null };
  metrics: BooksMetrics;
  events: LedgerEvent[];
  receipts: StoredReceipt[];
  recentChanges: PriceChangeRecord[];
  lastEvaluation: BooksResponse["pricingPolicy"]["lastEvaluation"];
  currentBasePriceAtomic: string;
  paidInputsPaused: boolean;
};

export function buildBooksResponse(input: BooksResponseInput): BooksResponse {
  const { marginPerSale, cumulativeSeries, ...metrics } = input.metrics;
  const { events, receipts } = input;
  const sales = new Map(events.filter((e) => e.type === "revenue" && e.receiptId).map((e) => [e.receiptId, e]));
  const receiptsById = new Map(receipts.map((receipt) => [receipt.id, receipt]));
  const revenue = events.filter((event) => event.type === "revenue");
  const outsideCallsCount = revenue.filter((event) => !event.isBuilder).length;

  return {
    network: input.deps.network,
    agentAccountId: input.deps.agentAccountId,
    hcsLedgerTopicId: input.deps.hcsLedgerTopicId,
    hcsLedgerTopicUrl: input.deps.explorer.topicUrl(input.deps.hcsLedgerTopicId),
    seed: input.deps.seed
      ? {
          txId: input.deps.seed.txId,
          amountHbar: input.deps.seed.amountHbar,
          amountUsdAtCheck: input.deps.seed.amountHbar * input.snapshot.hbarPriceUsd,
          timestamp: input.deps.seed.timestamp,
          hashScanTxUrl: input.deps.explorer.txUrl(input.deps.seed.txId),
          topUpsSinceSeed: input.snapshot.topUpsSinceSeed,
        }
      : null,
    summary: {
      ...metrics,
      paidCallsTotal: revenue.length,
      outsideCallsCount,
      builderCallsCount: revenue.length - outsideCallsCount,
      currentBasePriceUsdc: atomicUsdcToUsd(input.currentBasePriceAtomic),
      currentBasePriceAtomic: input.currentBasePriceAtomic,
      currentDisputedPriceUsdc: atomicUsdcToUsd(
        quotePriceAtomic({ basePriceAtomic: input.currentBasePriceAtomic, status: "DISPUTED" }),
      ),
      paidInputsPaused: input.paidInputsPaused,
      balanceUsdc: input.snapshot.balanceUsdc,
      balanceHbar: input.snapshot.balanceHbar,
    },
    marginPerSale: marginPerSale.map((row) => {
      const sale = row.receiptId ? sales.get(row.receiptId) : undefined;
      const receipt = row.receiptId ? receiptsById.get(row.receiptId) : undefined;
      return {
        ...row,
        pair: receipt?.query ?? null,
        status: receipt?.status ?? null,
        buyerAccountId: sale?.counterparty ?? null,
        isBuilder: sale?.isBuilder ?? false,
        paymentTxId: sale?.txId ?? null,
        paymentHashScanUrl: sale?.txId ? input.deps.explorer.txUrl(sale.txId) : null,
      };
    }),
    cumulativeSeries,
    pricingPolicy: {
      rule: PRICING_POLICY_DESCRIPTION,
      currentBasePriceAtomic: input.currentBasePriceAtomic,
      paidInputsPaused: input.paidInputsPaused,
      recentChanges: input.recentChanges,
      lastEvaluation: input.lastEvaluation,
    },
    entries: [...events].reverse().map((event) => ({
      ...event,
      hashScanTxUrl: event.txId ? input.deps.explorer.txUrl(event.txId) : null,
      hcsSequenceNumber: event.hcs?.sequenceNumber ?? null,
      hcsTransactionId: event.hcs?.transactionId ?? null,
      hcsHashScanTxUrl: event.hcs ? input.deps.explorer.txUrl(event.hcs.transactionId) : null,
      hcsMirrorMessageUrl: event.hcs
        ? input.deps.explorer.mirrorMessageUrl(event.hcs.topicId, event.hcs.sequenceNumber)
        : null,
    })),
  };
}
