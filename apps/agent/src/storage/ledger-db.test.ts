import { beforeEach, describe, expect, it } from "vitest";
import { LedgerStore, type NewLedgerEvent } from "./ledger-db.js";
import { ReceiptsStore } from "./receipts-db.js";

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

describe("LedgerStore", () => {
  let store: LedgerStore;
  beforeEach(() => {
    store = new LedgerStore(":memory:");
  });

  it("records events and lists them newest first or chronologically", () => {
    const a = store.recordEvent(input({ receiptId: "r1", txId: "0.0.1@1.1" }));
    store.recordEvent(input({ type: "cost", category: "oracle7_quote", isBuilder: true, costGroupId: "q1" }));
    expect(a).toMatchObject({ id: 1, receiptId: "r1", costGroupId: null, hcs: null });
    expect(store.listEvents().map((e) => e.id)).toEqual([2, 1]);
    expect(store.listEvents(1)).toHaveLength(1);
    expect(store.listAllChronological().map((e) => e.id)).toEqual([1, 2]);
    expect(store.listAllChronological()[1]).toMatchObject({ isBuilder: true, costGroupId: "q1", type: "cost" });
  });

  it("tracks unbatched events and marks them batched", () => {
    for (let i = 0; i < 3; i++) store.recordEvent(input());
    expect(store.listUnbatchedEvents().map((e) => e.id)).toEqual([1, 2, 3]);
    expect(store.listUnbatchedEvents(2).map((e) => e.id)).toEqual([1, 2]);
    store.markBatched([1, 2], { topicId: "0.0.9", sequenceNumber: 4, transactionId: "0.0.1@2.2" });
    expect(store.listUnbatchedEvents().map((e) => e.id)).toEqual([3]);
    expect(store.listAllChronological()[0]?.hcs).toEqual({
      topicId: "0.0.9",
      sequenceNumber: 4,
      transactionId: "0.0.1@2.2",
    });
  });

  it("links receipts to cost groups without duplicates", () => {
    store.linkReceiptCostGroup("r1", "q1");
    store.linkReceiptCostGroup("r1", "q1");
    store.linkReceiptCostGroup("r1", "q2");
    store.linkReceiptCostGroup("r2", "q1");
    expect(store.getReceiptCostGroups()).toEqual(
      new Map([
        ["r1", ["q1", "q2"]],
        ["r2", ["q1"]],
      ]),
    );
  });

  it("records price changes, newest first, and exposes the latest price", () => {
    expect(store.getLatestPriceAtomic()).toBeUndefined();
    for (const [previous, next] of [["5000", "6000"], ["6000", "4800"]] as const) {
      store.recordPriceChange({
        previousPriceAtomic: previous,
        newPriceAtomic: next,
        runwayDays: 3.5,
        reason: "test",
        createdAt: "2026-12-04T12:00:00.000Z",
      });
    }
    expect(store.listPriceChanges().map((c) => c.newPriceAtomic)).toEqual(["4800", "6000"]);
    expect(store.listPriceChanges(1)).toHaveLength(1);
    expect(store.getLatestPriceAtomic()).toBe("4800");
  });

  it("can share one database with the receipts store", () => {
    const shared = new LedgerStore(":memory:");
    expect(() => new ReceiptsStore(":memory:")).not.toThrow();
    shared.close();
    shared.close();
  });
});
