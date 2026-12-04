import { describe, expect, it } from "vitest";
import type { LedgerEvent } from "../storage/ledger-db.js";
import type { StoredReceipt } from "../storage/receipts-db.js";
import {
  atomicUsdcToUsd,
  computeBooksMetrics,
  ledgerEventsToCsv,
  tinybarsToHbar,
  tinybarsToUsd,
} from "./math.js";

let nextId = 1;
const event = (overrides: Partial<LedgerEvent>): LedgerEvent => ({
  id: nextId++,
  timestamp: "2026-12-04T12:00:00.000Z",
  type: "revenue",
  category: "x402_sale",
  counterparty: "0.0.500",
  isBuilder: false,
  amountUsd: 0.005,
  amountAtomic: "5000",
  asset: "0.0.429274",
  memo: "",
  receiptId: null,
  costGroupId: null,
  txId: null,
  hcs: null,
  ...overrides,
});

const receipt = (id: string, status: "AGREED" | "DISPUTED"): StoredReceipt => ({
  id,
  endpoint: "/v1/price",
  query: "HBAR-USDC",
  status,
  price: 0.05,
  payloadJson: "{}",
  payloadHash: "0x",
  signature: "0x",
  signerAddress: "0x",
  chain: "hedera:testnet",
  hcs: null,
  payment: null,
  createdAt: "2026-12-04T12:00:00.000Z",
});

const metrics = (events: LedgerEvent[], extra: Partial<Parameters<typeof computeBooksMetrics>[0]> = {}) =>
  computeBooksMetrics({
    events,
    receipts: [],
    receiptCostGroups: new Map(),
    balanceUsdc: 0,
    balanceHbar: 0,
    hbarPriceUsd: 0.05,
    nowIso: "2026-12-04T13:00:00.000Z",
    ...extra,
  });

describe("unit conversions", () => {
  it("converts atomic USDC and tinybars", () => {
    expect(atomicUsdcToUsd("5000")).toBe(0.005);
    expect(tinybarsToHbar(100_000_000n)).toBe(1);
    expect(tinybarsToUsd("1000000", 0.05)).toBeCloseTo(0.0005);
  });
});

describe("computeBooksMetrics", () => {
  it("separates builder from outside revenue and counts unique outside payers", () => {
    const result = metrics([
      event({ counterparty: "0.0.500" }),
      event({ counterparty: "0.0.500" }),
      event({ counterparty: "0.0.501", amountUsd: 0.01 }),
      event({ counterparty: "0.0.9", isBuilder: true, amountUsd: 1 }),
      event({ type: "cost", category: "oracle7_quote", amountUsd: 0.002 }),
      event({ type: "fee", category: "hcs_answer_fee", amountUsd: 0.001 }),
    ]);
    expect(result.outsideRevenueUsd).toBeCloseTo(0.02);
    expect(result.builderRevenueUsd).toBe(1);
    expect(result.totalRevenueUsd).toBeCloseTo(1.02);
    expect(result.totalCostsUsd).toBeCloseTo(0.003);
    expect(result.netOutsideProfitUsd).toBeCloseTo(0.017);
    expect(result.netTotalProfitUsd).toBeCloseTo(1.017);
    expect(result.uniqueOutsidePayers).toBe(2);
  });

  it("builds a chronological cumulative series", () => {
    const result = metrics([
      event({ timestamp: "2026-12-04T12:02:00.000Z", type: "cost", amountUsd: 0.001 }),
      event({ timestamp: "2026-12-04T12:01:00.000Z", amountUsd: 0.005 }),
      event({ timestamp: "2026-12-04T12:03:00.000Z", isBuilder: true, amountUsd: 0.5 }),
    ]);
    expect(result.cumulativeSeries.map((p) => p.timestamp)).toEqual([
      "2026-12-04T12:01:00.000Z",
      "2026-12-04T12:02:00.000Z",
      "2026-12-04T12:03:00.000Z",
    ]);
    expect(result.cumulativeSeries.map((p) => p.netOutsideProfitUsd)).toEqual([0.005, 0.004, 0.004]);
    expect(result.cumulativeSeries[2]).toMatchObject({ totalRevenueUsd: 0.505, outsideRevenueUsd: 0.005 });
  });

  it("computes agreement rate", () => {
    expect(metrics([]).agreementRate).toBeNull();
    const receipts = [receipt("a", "AGREED"), receipt("b", "AGREED"), receipt("c", "DISPUTED"), receipt("d", "AGREED")];
    expect(metrics([], { receipts }).agreementRate).toBe(0.75);
  });

  it("computes runway from average daily cost with a one day minimum denominator", () => {
    const costs = [event({ type: "cost", timestamp: "2026-12-04T12:00:00.000Z", amountUsd: 0.1 })];
    const sameDay = metrics(costs, { balanceUsdc: 1, balanceHbar: 10, hbarPriceUsd: 0.1 });
    expect(sameDay.balanceTotalUsd).toBeCloseTo(2);
    expect(sameDay.avgDailyCostUsd).toBeCloseTo(0.1);
    expect(sameDay.runwayDays).toBeCloseTo(20);

    const fourDays = metrics(costs, { balanceUsdc: 1, nowIso: "2026-12-08T12:00:00.000Z" });
    expect(fourDays.avgDailyCostUsd).toBeCloseTo(0.025);
    expect(fourDays.runwayDays).toBeCloseTo(40);
  });

  it("has null runway with zero costs", () => {
    const result = metrics([event({})], { balanceUsdc: 5 });
    expect(result.avgDailyCostUsd).toBe(0);
    expect(result.runwayDays).toBeNull();
  });
});

describe("margin per sale", () => {
  it("charges a single sale its direct fee and its oracle7 cost", () => {
    const result = metrics(
      [
        event({ receiptId: "r1", amountUsd: 0.005 }),
        event({ type: "cost", category: "oracle7_quote", amountUsd: 0.00048, costGroupId: "q1" }),
        event({ type: "fee", category: "hcs_answer_fee", amountUsd: 0.0001, receiptId: "r1" }),
      ],
      { receiptCostGroups: new Map([["r1", ["q1"]]]) },
    );
    const [row] = result.marginPerSale;
    expect(row?.allocatedCostUsd).toBeCloseTo(0.00058);
    expect(row?.marginUsd).toBeCloseTo(0.00442);
    expect(row?.marginPct).toBeCloseTo(0.884);
    expect(result.avgMarginPerSaleUsd).toBeCloseTo(0.00442);
  });

  it("splits one cached oracle7 cost across three sales", () => {
    const result = metrics(
      [
        event({ receiptId: "r1", timestamp: "2026-12-04T12:00:01.000Z" }),
        event({ receiptId: "r2", timestamp: "2026-12-04T12:00:02.000Z" }),
        event({ receiptId: "r3", timestamp: "2026-12-04T12:00:03.000Z" }),
        event({ type: "cost", amountUsd: 0.0006, costGroupId: "q1" }),
      ],
      {
        receiptCostGroups: new Map([
          ["r1", ["q1"]],
          ["r2", ["q1"]],
          ["r3", ["q1"]],
        ]),
      },
    );
    expect(result.marginPerSale.map((row) => row.receiptId)).toEqual(["r3", "r2", "r1"]);
    for (const row of result.marginPerSale) {
      expect(row.allocatedCostUsd).toBeCloseTo(0.0002);
      expect(row.marginUsd).toBeCloseTo(0.0048);
    }
  });

  it("clears a disputed sale's costs against its lower price", () => {
    const result = metrics(
      [
        event({ receiptId: "r1", amountUsd: 0.0025, amountAtomic: "2500" }),
        event({ type: "cost", amountUsd: 0.0005, costGroupId: "q1" }),
        event({ type: "fee", amountUsd: 0.0001, receiptId: "r1" }),
      ],
      { receiptCostGroups: new Map([["r1", ["q1"]]]) },
    );
    expect(result.marginPerSale[0]?.marginUsd).toBeCloseTo(0.0019);
    expect(result.marginPerSale[0]?.marginPct).toBeCloseTo(0.76);
  });

  it("has no averages without sales", () => {
    const result = metrics([event({ type: "cost", amountUsd: 0.1 })]);
    expect(result.marginPerSale).toEqual([]);
    expect(result.avgMarginPerSaleUsd).toBeNull();
    expect(result.avgMarginPct).toBeNull();
  });
});

describe("ledgerEventsToCsv", () => {
  it("escapes commas, quotes and newlines", () => {
    const csv = ledgerEventsToCsv([
      event({ id: 7, memo: 'said "hi", twice\nnow', receiptId: "r1", txId: "0.0.1@2.3" }),
    ]);
    const [header, row] = csv.split("\r\n");
    expect(header).toBe(
      "id,timestamp,type,category,counterparty,is_builder,amount_usd,amount_atomic,asset,memo,receipt_id,tx_id,hcs_sequence_number",
    );
    expect(row).toContain('"said ""hi"", twice\nnow"');
    expect(row).toMatch(/,r1,0\.0\.1@2\.3,$/);
  });
});
