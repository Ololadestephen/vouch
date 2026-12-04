import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LedgerStore, type NewLedgerEvent } from "../storage/ledger-db.js";
import type { ReceiptHcs } from "../storage/receipts-db.js";
import { HCS_MAX_PAYLOAD_BYTES, LedgerBatcher, buildLedgerBatchPayload } from "./batcher.js";

const input = (overrides: Partial<NewLedgerEvent> = {}): NewLedgerEvent => ({
  timestamp: "2026-12-04T12:00:00.000Z",
  type: "revenue",
  category: "x402_sale",
  counterparty: "0.0.500",
  isBuilder: false,
  amountUsd: 0.005,
  amountAtomic: "5000",
  asset: "0.0.429274",
  memo: "sale",
  ...overrides,
});

function setup() {
  const store = new LedgerStore(":memory:");
  const messages: string[] = [];
  const publisher = {
    async publishBatch(message: string): Promise<ReceiptHcs> {
      messages.push(message);
      await Promise.resolve();
      return { topicId: "0.0.9", sequenceNumber: messages.length, transactionId: `0.0.1@2.${messages.length}` };
    },
  };
  const batcher = new LedgerBatcher({ store, publisher });
  return { store, messages, batcher };
}

describe("LedgerBatcher", () => {
  afterEach(() => vi.useRealTimers());

  it("flushes automatically on the 20th event and marks every row batched", async () => {
    const { store, messages, batcher } = setup();
    for (let i = 0; i < 19; i++) {
      store.recordEvent(input());
      await batcher.notifyNewEvent();
    }
    expect(messages).toHaveLength(0);

    store.recordEvent(input());
    await batcher.notifyNewEvent();
    expect(messages).toHaveLength(1);
    expect(JSON.parse(messages[0] ?? "{}")).toMatchObject({ type: "ledger_batch", count: 20, fromId: 1, toId: 20 });
    expect(store.listUnbatchedEvents()).toEqual([]);
    expect(store.listAllChronological().every((e) => e.hcs?.sequenceNumber === 1)).toBe(true);
  });

  it("flushes on the interval timer and ignores empty ticks", async () => {
    vi.useFakeTimers();
    const { store, messages, batcher } = setup();
    batcher.start();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(messages).toHaveLength(0);

    store.recordEvent(input());
    store.recordEvent(input());
    await vi.advanceTimersByTimeAsync(60_000);
    expect(messages).toHaveLength(1);
    expect(JSON.parse(messages[0] ?? "{}").count).toBe(2);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(messages).toHaveLength(1);
    batcher.stop();
  });

  it("never publishes the same events twice on concurrent flushes", async () => {
    const { store, messages, batcher } = setup();
    for (let i = 0; i < 5; i++) store.recordEvent(input());
    const results = await Promise.all([batcher.flush(), batcher.flush(), batcher.flush()]);
    expect(messages).toHaveLength(1);
    expect(results.filter((r) => r !== null)).toHaveLength(1);
  });

  it("reports flushed batches and retries after a publish failure", async () => {
    const store = new LedgerStore(":memory:");
    const flushed: number[] = [];
    let fail = true;
    const batcher = new LedgerBatcher({
      store,
      publisher: {
        async publishBatch() {
          await Promise.resolve();
          if (fail) throw new Error("hcs down");
          return { topicId: "0.0.9", sequenceNumber: 1, transactionId: "0.0.1@2.2" };
        },
      },
      onFlushed: (result) => flushed.push(result.count),
    });
    store.recordEvent(input());
    await expect(batcher.flush()).rejects.toThrow("hcs down");
    expect(store.listUnbatchedEvents()).toHaveLength(1);
    fail = false;
    expect((await batcher.flush())?.count).toBe(1);
    expect(flushed).toEqual([1]);
  });
});

describe("buildLedgerBatchPayload", () => {
  let events: ReturnType<LedgerStore["listAllChronological"]>;
  beforeEach(() => {
    const store = new LedgerStore(":memory:");
    for (let i = 0; i < 20; i++) {
      store.recordEvent(
        input({
          type: i % 2 === 0 ? "revenue" : "cost",
          txId: `0.0.7162784@1796378374.${String(i).padStart(9, "0")}`,
          amountUsd: i % 2 === 0 ? 0.005 : 0.00048,
        }),
      );
    }
    events = store.listAllChronological();
  });

  it("summarises revenue, costs and a deterministic entries hash", () => {
    const payload = JSON.parse(buildLedgerBatchPayload(events.slice(0, 2), "2026-12-04T12:01:00.000Z"));
    expect(payload).toMatchObject({
      v: 1,
      type: "ledger_batch",
      count: 2,
      fromId: 1,
      toId: 2,
      revenueUsd: 0.005,
      costsUsd: 0.00048,
      flushedAt: "2026-12-04T12:01:00.000Z",
    });
    expect(payload.entriesHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(buildLedgerBatchPayload(events.slice(0, 2), "x")).toBe(buildLedgerBatchPayload(events.slice(0, 2), "x"));
  });

  it("stays within the HCS size budget even with long transaction ids", () => {
    const longTx = events.map((event) => ({ ...event, txId: `0.0.7162784@1796378374.${"9".repeat(200)}${event.id}` }));
    const payload = buildLedgerBatchPayload(longTx);
    expect(Buffer.byteLength(payload, "utf8")).toBeLessThanOrEqual(HCS_MAX_PAYLOAD_BYTES);
    expect(Buffer.byteLength(buildLedgerBatchPayload(events), "utf8")).toBeLessThanOrEqual(HCS_MAX_PAYLOAD_BYTES);
  });
});
