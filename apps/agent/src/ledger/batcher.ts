import { hashPayload } from "../signing/signer.js";
import type { LedgerEvent } from "../storage/ledger-db.js";
import type { LedgerStore } from "../storage/ledger-db.js";
import type { ReceiptHcs } from "../storage/receipts-db.js";

export const LEDGER_BATCH_MAX_EVENTS = 20;
export const LEDGER_BATCH_INTERVAL_MS = 60_000;
export const HCS_MAX_PAYLOAD_BYTES = 950;
const USD_DECIMALS = 6;

export type LedgerBatchPublisher = { publishBatch(message: string): Promise<ReceiptHcs> };

export type LedgerBatchSummary = {
  v: 1;
  type: "ledger_batch";
  count: number;
  fromId: number;
  toId: number;
  revenueUsd: number;
  costsUsd: number;
  entriesHash: string;
  txIds: string[];
  flushedAt: string;
};

export type FlushResult = { hcs: ReceiptHcs; count: number; eventIds: number[] };

const roundUsd = (value: number): number => Number(value.toFixed(USD_DECIMALS));

export function buildLedgerBatchPayload(events: LedgerEvent[], flushedAt = new Date().toISOString()): string {
  const ids = events.map((event) => event.id);
  const sumOf = (predicate: (event: LedgerEvent) => boolean) =>
    roundUsd(events.filter(predicate).reduce((total, event) => total + event.amountUsd, 0));
  const summary: LedgerBatchSummary = {
    v: 1,
    type: "ledger_batch",
    count: events.length,
    fromId: Math.min(...ids),
    toId: Math.max(...ids),
    revenueUsd: sumOf((event) => event.type === "revenue"),
    costsUsd: sumOf((event) => event.type !== "revenue"),
    entriesHash: hashPayload(
      events.map((event) => ({
        id: event.id,
        timestamp: event.timestamp,
        type: event.type,
        category: event.category,
        counterparty: event.counterparty,
        isBuilder: event.isBuilder,
        amountUsd: event.amountUsd,
        amountAtomic: event.amountAtomic,
        asset: event.asset,
        receiptId: event.receiptId,
        txId: event.txId,
      })),
    ),
    txIds: [...new Set(events.flatMap((event) => (event.txId ? [event.txId] : [])))],
    flushedAt,
  };

  let json = JSON.stringify(summary);
  while (Buffer.byteLength(json, "utf8") > HCS_MAX_PAYLOAD_BYTES && summary.txIds.length > 0) {
    summary.txIds = summary.txIds.slice(0, Math.floor(summary.txIds.length / 2));
    json = JSON.stringify(summary);
  }
  return json;
}

export type LedgerBatcherOptions = {
  store: LedgerStore;
  publisher: LedgerBatchPublisher;
  maxEvents?: number;
  intervalMs?: number;
  onFlushed?: (result: FlushResult) => void;
};

export class LedgerBatcher {
  private readonly maxEvents: number;
  private readonly intervalMs: number;
  private tail: Promise<unknown> = Promise.resolve();
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly options: LedgerBatcherOptions) {
    this.maxEvents = options.maxEvents ?? LEDGER_BATCH_MAX_EVENTS;
    this.intervalMs = options.intervalMs ?? LEDGER_BATCH_INTERVAL_MS;
  }

  flush(): Promise<FlushResult | null> {
    const result = this.tail.then(() => this.flushOnce());
    this.tail = result.catch(() => null);
    return result;
  }

  async notifyNewEvent(): Promise<void> {
    if (this.options.store.listUnbatchedEvents(this.maxEvents).length >= this.maxEvents) {
      await this.flush();
    }
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      this.flush().catch((error: unknown) => {
        console.error("ledger batch flush failed, will retry:", error instanceof Error ? error.message : error);
      });
    }, this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async flushOnce(): Promise<FlushResult | null> {
    const events = this.options.store.listUnbatchedEvents(this.maxEvents);
    if (events.length === 0) return null;
    const hcs = await this.options.publisher.publishBatch(buildLedgerBatchPayload(events));
    const eventIds = events.map((event) => event.id);
    this.options.store.markBatched(eventIds, hcs);
    const result = { hcs, count: events.length, eventIds };
    this.options.onFlushed?.(result);
    return result;
  }
}
