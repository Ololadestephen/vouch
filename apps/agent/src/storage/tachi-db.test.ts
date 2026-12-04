import { describe, expect, it } from "vitest";
import { LedgerStore } from "./ledger-db.js";
import { TachiStore, type TachiEventInput } from "./tachi-db.js";
import { openSqlite } from "./sqlite.js";

const charge = (n: number, overrides: Partial<TachiEventInput> = {}): TachiEventInput => ({
  timestamp: `2026-12-05T12:00:0${n}.000Z`,
  kind: "charge",
  endpoint: "/v1/risk",
  query: "BTC",
  challengeId: `0xc${n}`,
  buyerAddress: "0xB0B",
  amountAtomic: "5000",
  receiptHash: `0xr${n}`,
  txHash: `0xt${n}`,
  reason: null,
  ...overrides,
});

describe("TachiStore", () => {
  it("records and lists events newest first", () => {
    const store = new TachiStore(openSqlite(":memory:"));
    store.recordEvent(charge(1));
    store.recordEvent(charge(2, { endpoint: "/v1/price", query: "BTC-USD" }));
    expect(store.list().map((event) => event.txHash)).toEqual(["0xt2", "0xt1"]);
    expect(store.list(1)).toHaveLength(1);
  });

  it("detects replayed transactions and challenges but ignores rejections", () => {
    const store = new TachiStore(openSqlite(":memory:"));
    store.recordEvent(charge(1));
    store.recordEvent(charge(9, { kind: "cap_rejected", txHash: null, challengeId: "0xrej", reason: "DailyCapExceeded" }));
    expect(store.hasTxOrChallenge("0xt1", "0xother")).toBe(true);
    expect(store.hasTxOrChallenge("0xother", "0xc1")).toBe(true);
    expect(store.hasTxOrChallenge("0xother", "0xrej")).toBe(false);
    expect(store.hasTxOrChallenge("0xnew", "0xnew")).toBe(false);
  });

  it("refuses a duplicate transaction hash", () => {
    const store = new TachiStore(openSqlite(":memory:"));
    store.recordEvent(charge(1));
    expect(() => store.recordEvent(charge(2, { txHash: "0xt1" }))).toThrow();
  });

  it("summarises charges, test tokens, rejections and unique buyers", () => {
    const store = new TachiStore(openSqlite(":memory:"));
    store.recordEvent(charge(1));
    store.recordEvent(charge(2, { buyerAddress: "0xb0b", amountAtomic: "2500" }));
    store.recordEvent(charge(3, { buyerAddress: "0xC0DE" }));
    store.recordEvent(charge(4, { kind: "cap_rejected", txHash: null, amountAtomic: "5000" }));
    expect(store.summary()).toEqual({
      totalChargesCount: 3,
      totalTestTokensAtomic: "12500",
      capRejectionsCount: 1,
      uniqueBuyers: 2,
    });
  });

  it("is isolated from the Hedera ledger on the same connection", () => {
    const db = openSqlite(":memory:");
    const ledger = new LedgerStore(db);
    const tachi = new TachiStore(db);
    tachi.recordEvent(charge(1));
    tachi.recordEvent(charge(2));
    expect(ledger.listAllChronological()).toEqual([]);
    ledger.recordEvent({
      timestamp: "2026-12-05T12:10:00.000Z",
      type: "revenue",
      category: "x402_sale",
      counterparty: "0.0.5",
      isBuilder: false,
      amountUsd: 0.005,
      amountAtomic: "5000",
      asset: "0.0.429274",
      memo: "sale",
      receiptId: null,
      costGroupId: null,
      txId: "0.0.1@1.1",
    });
    expect(tachi.list()).toHaveLength(2);
    expect(ledger.listAllChronological()).toHaveLength(1);
    expect(tachi.summary().totalChargesCount).toBe(2);
  });
});
