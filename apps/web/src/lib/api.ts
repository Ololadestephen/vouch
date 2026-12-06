import type { Books } from "./books-types";
import type { Health, Identity } from "./identity-types";
import type { TachiBooks } from "./tachi-types";
import type { TrackRecordResponse } from "./track-record-types";
import type { ReceiptDetail } from "./receipt-types";

export type { Books, BooksSummary } from "./books-types";

export const AGENT_URL = (process.env.NEXT_PUBLIC_AGENT_URL ?? "https://usevouch.fly.dev").replace(/\/+$/, "");

export const HASHSCAN = "https://hashscan.io/testnet";

export type HederaNetworkParam = "testnet" | "mainnet";

export const booksPath = (network: HederaNetworkParam): string => (network === "mainnet" ? "/books?network=mainnet" : "/books");

export const hashScanFor = (chain: string): string => (chain === "hedera:mainnet" ? "https://hashscan.io/mainnet" : HASHSCAN);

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
  sources?: { source: string; value: number; deviationPct: number; outlier: boolean }[];
  failedSources?: { source: string }[];
  votes?: { classifier: string; stance: string }[];
  failedClassifiers?: { source: string }[];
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
export const getBooks = (network: HederaNetworkParam = "testnet") =>
  getJson<Books>(network === "mainnet" ? "/v1/books?network=mainnet" : "/v1/books");
export type ReceiptFilters = { endpoint?: string; status?: string; buyer?: string; limit?: number; network?: HederaNetworkParam };

export async function getReceipts(filters: ReceiptFilters = {}): Promise<ReceiptRow[] | null> {
  const params = new URLSearchParams({ limit: String(filters.limit ?? 15) });
  for (const key of ["endpoint", "status", "buyer"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (filters.network === "mainnet") params.set("network", "mainnet");
  return (await getJson<{ receipts: ReceiptRow[] }>(`/v1/receipts?${params}`))?.receipts ?? null;
}

export const getReceipt = (id: string) => getJson<ReceiptDetail>(`/v1/receipt/${encodeURIComponent(id)}`);
export const getTrackRecord = () => getJson<TrackRecordResponse>("/v1/track-record");
export const getTachiBooks = () => getJson<TachiBooks>("/v1/tachi/books");
export const getIdentity = () => getJson<Identity>("/v1/identity");

export { formatClock, formatDate, formatPrice, formatTime, formatUsd, shortAccount, shortHash } from "./format";
