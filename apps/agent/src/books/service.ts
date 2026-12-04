import {
  type BooksMetrics,
  atomicUsdcToUsd,
  computeBooksMetrics,
  ledgerEventsToCsv,
  tinybarsToUsd,
} from "../ledger/math.js";
import {
  type AdaptivePriceDecision,
  MIN_BASE_PRICE_ATOMIC,
  NO_DEMAND_REASON,
  evaluateAdaptivePrice,
} from "../pricing/adaptive.js";
import type { LedgerEvent, LedgerStore } from "../storage/ledger-db.js";
import type { StoredReceipt } from "../storage/receipts-db.js";
import { buildBooksResponse } from "./response.js";
import type { BooksService, BooksServiceDeps } from "./types.js";

export const HCS_SUBMIT_FEE_USD = 0.0001;
export const HEDERA_FEE_ACCOUNT = "0.0.98";
export const DEFAULT_PRICING_LOOP_MS = 6 * 60 * 60 * 1000;
export const BALANCE_CACHE_MS = 15_000;
const ALL_RECEIPTS_LIMIT = 10_000;
const HCS_FEE_ATOMIC = "100";
const HBAR_ASSET = "0.0.0";
const RECENT_PRICE_CHANGES = 10;

type Snapshot = { balanceUsdc: number; balanceHbar: number; hbarPriceUsd: number; topUpsSinceSeed: number | null };

export function createBooksService(deps: BooksServiceDeps): BooksService {
  const { ledger, batcher, explorer } = deps;
  const builderAccounts = new Set(deps.builderAccounts);
  const now = deps.now ?? Date.now;
  const pricingWindowMs = deps.pricingWindowMs ?? DEFAULT_PRICING_LOOP_MS;
  let currentBasePriceAtomic = restoreBasePrice();
  let lastEvaluation: { action: string; reason: string; evaluatedAt: string } | null = null;
  let paidInputsPaused = false;
  let cached: { at: number; snapshot: Snapshot } | undefined;
  let timer: NodeJS.Timeout | undefined;

  function restoreBasePrice(): string {
    const persisted = ledger.getLatestPriceAtomic();
    if (persisted === undefined) return deps.initialBasePriceAtomic;
    if (BigInt(persisted) >= MIN_BASE_PRICE_ATOMIC) return persisted;
    ledger.recordPriceChange({
      previousPriceAtomic: persisted,
      newPriceAtomic: deps.initialBasePriceAtomic,
      runwayDays: null,
      reason: "Restored base price to 0.005 USDC after setting 0.003 USDC (3000 atomic) margin floor",
      createdAt: new Date(now()).toISOString(),
    });
    return deps.initialBasePriceAtomic;
  }

  async function readTopUps(): Promise<number | null> {
    if (!deps.seed || !deps.balances.countTopUpsSinceSeed) return null;
    return deps.balances.countTopUpsSinceSeed().catch(() => null);
  }

  async function readSnapshot(force: boolean): Promise<Snapshot> {
    if (!force && cached && now() - cached.at < BALANCE_CACHE_MS) return cached.snapshot;
    const [balances, hbarPriceUsd, topUpsSinceSeed] = await Promise.all([
      deps.balances.readBalances(),
      deps.balances.getHbarPriceUsd(),
      readTopUps(),
    ]);
    const snapshot = { ...balances, hbarPriceUsd, topUpsSinceSeed };
    cached = { at: now(), snapshot };
    return snapshot;
  }

  function metricsFor(snapshot: Snapshot, receipts: StoredReceipt[]): BooksMetrics {
    return computeBooksMetrics({
      events: ledger.listAllChronological(),
      receipts,
      receiptCostGroups: ledger.getReceiptCostGroups(),
      balanceUsdc: snapshot.balanceUsdc,
      balanceHbar: snapshot.balanceHbar,
      hbarPriceUsd: snapshot.hbarPriceUsd,
      nowIso: new Date(now()).toISOString(),
    });
  }

  function record(event: Parameters<LedgerStore["recordEvent"]>[0]): LedgerEvent {
    const recorded = ledger.recordEvent(event);
    void batcher.notifyNewEvent().catch((error: unknown) => {
      console.error("ledger batch flush failed, will retry:", error instanceof Error ? error.message : error);
    });
    return recorded;
  }

  async function evaluatePricing(): Promise<AdaptivePriceDecision> {
    const snapshot = await readSnapshot(true);
    const { runwayDays } = metricsFor(snapshot, deps.receipts.list({ limit: ALL_RECEIPTS_LIMIT }));
    const windowStart = now() - pricingWindowMs;
    const outsideSalesInWindow = ledger
      .listAllChronological()
      .filter((event) => event.type === "revenue" && !event.isBuilder && Date.parse(event.timestamp) >= windowStart).length;
    const decision = evaluateAdaptivePrice({ currentPriceAtomic: currentBasePriceAtomic, runwayDays, outsideSalesInWindow });
    paidInputsPaused = decision.pausePaidInputs;
    lastEvaluation = { action: decision.action, reason: decision.reason, evaluatedAt: new Date(now()).toISOString() };
    if (decision.reason === NO_DEMAND_REASON) console.log(`pricing: ${decision.reason}`);
    if (decision.changed) {
      currentBasePriceAtomic = decision.nextPriceAtomic;
      ledger.recordPriceChange({
        previousPriceAtomic: decision.previousPriceAtomic,
        newPriceAtomic: decision.nextPriceAtomic,
        runwayDays: decision.runwayDays,
        reason: decision.reason,
        createdAt: new Date(now()).toISOString(),
      });
    }
    return decision;
  }

  return {
    getCurrentBasePriceAtomic: () => currentBasePriceAtomic,
    isPaidInputsPaused: () => paidInputsPaused,

    recordSaleRevenue(input) {
      return record({
        timestamp: input.timestamp ?? new Date(now()).toISOString(),
        type: "revenue",
        category: "x402_sale",
        counterparty: input.buyerAccountId ?? "unknown",
        isBuilder: input.buyerAccountId !== null && builderAccounts.has(input.buyerAccountId),
        amountUsd: atomicUsdcToUsd(input.priceAtomic),
        amountAtomic: input.priceAtomic,
        asset: input.asset,
        memo: `x402 sale ${input.label}`,
        receiptId: input.receiptId,
        txId: input.paymentTxId,
      });
    },

    recordHcsAnswerFee(input) {
      return record({
        timestamp: input.timestamp ?? new Date(now()).toISOString(),
        type: "fee",
        category: "hcs_answer_fee",
        counterparty: HEDERA_FEE_ACCOUNT,
        isBuilder: false,
        amountUsd: HCS_SUBMIT_FEE_USD,
        amountAtomic: HCS_FEE_ATOMIC,
        asset: "USD",
        memo: "HCS answers topic submit fee",
        receiptId: input.receiptId,
        txId: input.txId,
      });
    },

    recordOracle7Cost(cost, hbarPriceUsd) {
      return record({
        timestamp: cost.fetchedAt,
        type: "cost",
        category: "oracle7_quote",
        counterparty: cost.payTo,
        isBuilder: false,
        amountUsd: tinybarsToUsd(cost.amountTinybars, hbarPriceUsd),
        amountAtomic: cost.amountTinybars,
        asset: HBAR_ASSET,
        memo: `oracle7.lien.eth quote ${cost.oraclePair}`,
        costGroupId: cost.costGroupId,
        txId: cost.txId,
      });
    },

    recordClassifierCost(cost) {
      return record({
        timestamp: cost.timestamp,
        type: "cost",
        category: cost.category,
        counterparty: cost.counterparty,
        isBuilder: false,
        amountUsd: cost.costUsd,
        amountAtomic: String(cost.usage.inputTokens + cost.usage.outputTokens),
        asset: "USD",
        memo: `${cost.model} (${cost.asset}, ${cost.usage.inputTokens}in/${cost.usage.outputTokens}out)`,
        costGroupId: cost.costGroupId,
      });
    },

    linkReceiptCostGroups(receiptId, sources) {
      for (const source of sources) {
        if (source.costGroupId) ledger.linkReceiptCostGroup(receiptId, source.costGroupId);
      }
    },

    evaluatePricing,

    startPricingLoop(intervalMs = DEFAULT_PRICING_LOOP_MS) {
      if (timer) return;
      timer = setInterval(() => {
        evaluatePricing().catch((error: unknown) => {
          console.error("pricing evaluation failed:", error instanceof Error ? error.message : error);
        });
      }, intervalMs);
      timer.unref();
    },

    stopPricingLoop() {
      clearInterval(timer);
      timer = undefined;
    },

    flushLedger: () => batcher.flush(),

    async getBooks() {
      const snapshot = await readSnapshot(false);
      const receipts = deps.receipts.list({ limit: ALL_RECEIPTS_LIMIT });
      return buildBooksResponse({
        deps,
        snapshot,
        metrics: metricsFor(snapshot, receipts),
        events: ledger.listAllChronological(),
        receipts,
        recentChanges: ledger.listPriceChanges(RECENT_PRICE_CHANGES),
        lastEvaluation,
        currentBasePriceAtomic,
        paidInputsPaused,
      });
    },

    getCsv: () => ledgerEventsToCsv(ledger.listAllChronological()),
  };
}
