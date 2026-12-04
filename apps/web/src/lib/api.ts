import type { ReceiptDetail } from "./receipt-types";

export const AGENT_URL = (process.env.NEXT_PUBLIC_AGENT_URL ?? "https://usevouch.fly.dev").replace(/\/+$/, "");

export const HASHSCAN = "https://hashscan.io/testnet";

export type Health = {
  milestone: string;
  agentAccountId: string | null;
  currentBasePriceAtomic: string;
  paidInputsPaused: boolean;
  ensName: string | null;
  erc8004AgentId: string | null;
};

export type BooksSummary = {
  outsideRevenueUsd: number;
  builderRevenueUsd: number;
  totalCostsUsd: number;
  netOutsideProfitUsd: number;
  paidCallsTotal: number;
  outsideCallsCount: number;
  builderCallsCount: number;
  uniqueOutsidePayers: number;
  agreementRate: number | null;
  runwayDays: number | null;
  currentBasePriceAtomic: string;
  currentBasePriceUsdc: number;
  currentDisputedPriceUsdc: number;
};

export type Books = {
  seed: { txId: string; amountHbar: number; timestamp: string | null; hashScanTxUrl: string } | null;
  summary: BooksSummary;
  entries: { counterparty: string; isBuilder: boolean }[];
};

export type ReceiptRow = {
  receiptId: string;
  endpoint: string;
  pair?: string;
  asset?: string;
  price?: number;
  stance?: string;
  confidence?: number;
  status: "AGREED" | "DISPUTED";
  createdAt: string;
  payment: { buyerAccountId: string | null; priceAtomic: string | null; hashScanTxUrl: string } | null;
};

async function getJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${AGENT_URL}${path}`, { cache: "no-store" });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getHealth = () => getJson<Health>("/health");
export const getBooks = () => getJson<Books>("/v1/books");
export type ReceiptFilters = { endpoint?: string; status?: string; buyer?: string; limit?: number };

export async function getReceipts(filters: ReceiptFilters = {}): Promise<ReceiptRow[] | null> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 15) });
  for (const key of ["endpoint", "status", "buyer"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  return (await getJson<{ receipts: ReceiptRow[] }>(`/v1/receipts?${params}`))?.receipts ?? null;
}

export const getReceipt = (id: string) => getJson<ReceiptDetail>(`/v1/receipt/${encodeURIComponent(id)}`);
export const getIdentity = () => getJson<Record<string, unknown>>("/v1/identity");

export function formatUsd(value: number): string {
  const abs = Math.abs(value);
  let digits = 6;
  if (abs === 0 || abs >= 1) digits = 2;
  else if (abs >= 0.01) digits = 4;
  return `${value < 0 ? "-" : ""}$${abs.toFixed(digits)}`;
}

export function formatPrice(value: number): string {
  return value >= 100 ? value.toFixed(2) : value.toPrecision(4);
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const time = date.toISOString().slice(11, 16);
  return `${month} ${date.getUTCDate()}, ${time} UTC`;
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export const shortHash = (value: string): string => (value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value);

export const shortAccount = (value: string | null): string => (value ? shortHash(value) : "unknown");
