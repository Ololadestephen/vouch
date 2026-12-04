import type { StoredReceipt } from "../storage/receipts-db.js";
import type { LedgerEvent } from "../storage/ledger-db.js";

const ATOMIC_USDC_PER_USD = 1_000_000;
const TINYBARS_PER_HBAR = 100_000_000;
const MS_PER_DAY = 86_400_000;

export function atomicUsdcToUsd(atomic: string): number {
  return Number(atomic) / ATOMIC_USDC_PER_USD;
}

export function tinybarsToHbar(tinybars: number | bigint | string): number {
  return Number(tinybars) / TINYBARS_PER_HBAR;
}

export function tinybarsToUsd(tinybars: number | bigint | string, hbarPriceUsd: number): number {
  return tinybarsToHbar(tinybars) * hbarPriceUsd;
}

export type MarginRow = {
  eventId: number;
  receiptId: string | null;
  timestamp: string;
  revenueUsd: number;
  allocatedCostUsd: number;
  marginUsd: number;
  marginPct: number;
};

export type CumulativePoint = {
  timestamp: string;
  outsideRevenueUsd: number;
  totalRevenueUsd: number;
  costsUsd: number;
  netOutsideProfitUsd: number;
};

export type BooksMetrics = {
  outsideRevenueUsd: number;
  builderRevenueUsd: number;
  totalRevenueUsd: number;
  totalCostsUsd: number;
  netOutsideProfitUsd: number;
  netTotalProfitUsd: number;
  uniqueOutsidePayers: number;
  agreementRate: number | null;
  balanceTotalUsd: number;
  avgDailyCostUsd: number;
  runwayDays: number | null;
  marginPerSale: MarginRow[];
  avgMarginPerSaleUsd: number | null;
  avgMarginPct: number | null;
  cumulativeSeries: CumulativePoint[];
};

export type BooksInput = {
  events: LedgerEvent[];
  receipts: StoredReceipt[];
  receiptCostGroups: Map<string, string[]>;
  balanceUsdc: number;
  balanceHbar: number;
  hbarPriceUsd: number;
  nowIso?: string;
};

const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const mean = (values: number[]): number | null => (values.length === 0 ? null : sum(values) / values.length);
const isCost = (event: LedgerEvent): boolean => event.type === "cost" || event.type === "fee";
function byTimeThenId(a: LedgerEvent, b: LedgerEvent): number {
  if (a.timestamp === b.timestamp) return a.id - b.id;
  return a.timestamp < b.timestamp ? -1 : 1;
}

function computeMarginPerSale(events: LedgerEvent[], receiptCostGroups: Map<string, string[]>): MarginRow[] {
  const groupCost = new Map<string, number>();
  for (const event of events) {
    if (event.type === "cost" && event.costGroupId) {
      groupCost.set(event.costGroupId, (groupCost.get(event.costGroupId) ?? 0) + event.amountUsd);
    }
  }
  const groupShares = new Map<string, number>();
  for (const groups of receiptCostGroups.values()) {
    for (const group of new Set(groups)) groupShares.set(group, (groupShares.get(group) ?? 0) + 1);
  }

  return events
    .filter((event) => event.type === "revenue")
    .sort((a, b) => byTimeThenId(b, a))
    .map((sale) => {
      const direct = sale.receiptId
        ? sum(events.filter((e) => e.type === "fee" && e.receiptId === sale.receiptId).map((e) => e.amountUsd))
        : 0;
      const groups = [...new Set(sale.receiptId ? receiptCostGroups.get(sale.receiptId) : undefined)];
      const amortized = sum(
        groups.map((group) => (groupCost.get(group) ?? 0) / Math.max(1, groupShares.get(group) ?? 1)),
      );
      const allocatedCostUsd = direct + amortized;
      const marginUsd = sale.amountUsd - allocatedCostUsd;
      return {
        eventId: sale.id,
        receiptId: sale.receiptId,
        timestamp: sale.timestamp,
        revenueUsd: sale.amountUsd,
        allocatedCostUsd,
        marginUsd,
        marginPct: sale.amountUsd > 0 ? marginUsd / sale.amountUsd : 0,
      };
    });
}

function computeCumulativeSeries(events: LedgerEvent[]): CumulativePoint[] {
  let outsideRevenueUsd = 0;
  let totalRevenueUsd = 0;
  let costsUsd = 0;
  return [...events].sort(byTimeThenId).map((event) => {
    if (event.type === "revenue") {
      totalRevenueUsd += event.amountUsd;
      if (!event.isBuilder) outsideRevenueUsd += event.amountUsd;
    } else {
      costsUsd += event.amountUsd;
    }
    return {
      timestamp: event.timestamp,
      outsideRevenueUsd,
      totalRevenueUsd,
      costsUsd,
      netOutsideProfitUsd: outsideRevenueUsd - costsUsd,
    };
  });
}

export function computeBooksMetrics(input: BooksInput): BooksMetrics {
  const { events, receipts } = input;
  const revenue = events.filter((event) => event.type === "revenue");
  const outsideRevenueUsd = sum(revenue.filter((e) => !e.isBuilder).map((e) => e.amountUsd));
  const builderRevenueUsd = sum(revenue.filter((e) => e.isBuilder).map((e) => e.amountUsd));
  const totalCostsUsd = sum(events.filter(isCost).map((e) => e.amountUsd));
  const totalRevenueUsd = outsideRevenueUsd + builderRevenueUsd;

  const balanceTotalUsd = input.balanceUsdc + input.balanceHbar * input.hbarPriceUsd;
  const nowMs = Date.parse(input.nowIso ?? new Date().toISOString());
  const firstEventMs = Math.min(...events.map((event) => Date.parse(event.timestamp)));
  const elapsedDays = Math.max(1, (nowMs - firstEventMs) / MS_PER_DAY);
  const avgDailyCostUsd = totalCostsUsd > 0 ? totalCostsUsd / elapsedDays : 0;

  const marginPerSale = computeMarginPerSale(events, input.receiptCostGroups);

  return {
    outsideRevenueUsd,
    builderRevenueUsd,
    totalRevenueUsd,
    totalCostsUsd,
    netOutsideProfitUsd: outsideRevenueUsd - totalCostsUsd,
    netTotalProfitUsd: totalRevenueUsd - totalCostsUsd,
    uniqueOutsidePayers: new Set(revenue.filter((e) => !e.isBuilder).map((e) => e.counterparty)).size,
    agreementRate:
      receipts.length === 0 ? null : receipts.filter((r) => r.status === "AGREED").length / receipts.length,
    balanceTotalUsd,
    avgDailyCostUsd,
    runwayDays: avgDailyCostUsd > 0 ? balanceTotalUsd / avgDailyCostUsd : null,
    marginPerSale,
    avgMarginPerSaleUsd: mean(marginPerSale.map((row) => row.marginUsd)),
    avgMarginPct: mean(marginPerSale.map((row) => row.marginPct)),
    cumulativeSeries: computeCumulativeSeries(events),
  };
}

const CSV_COLUMNS = [
  "id",
  "timestamp",
  "type",
  "category",
  "counterparty",
  "is_builder",
  "amount_usd",
  "amount_atomic",
  "asset",
  "memo",
  "receipt_id",
  "tx_id",
  "hcs_sequence_number",
] as const;

function csvField(value: string | number | null): string {
  const text = value === null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function ledgerEventsToCsv(events: LedgerEvent[]): string {
  const rows = events.map((event) =>
    [
      event.id,
      event.timestamp,
      event.type,
      event.category,
      event.counterparty,
      event.isBuilder ? 1 : 0,
      event.amountUsd,
      event.amountAtomic,
      event.asset,
      event.memo,
      event.receiptId,
      event.txId,
      event.hcs?.sequenceNumber ?? null,
    ]
      .map(csvField)
      .join(","),
  );
  return [CSV_COLUMNS.join(","), ...rows].join("\r\n");
}
