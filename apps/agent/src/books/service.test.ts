import { beforeEach, describe, expect, it } from "vitest";
import { LedgerBatcher } from "../ledger/batcher.js";
import { LedgerStore } from "../storage/ledger-db.js";
import { ReceiptsStore, type StoredReceipt } from "../storage/receipts-db.js";
import { openSqlite } from "../storage/sqlite.js";
import { HCS_SUBMIT_FEE_USD, createBooksService } from "./service.js";
import type { BooksService } from "./types.js";

const receipt = (id: string, status: "AGREED" | "DISPUTED" = "AGREED"): StoredReceipt => ({
  id,
  endpoint: "/v1/price",
  query: "HBAR-USDC",
  status,
  price: 0.048,
  payloadJson: "{}",
  payloadHash: "0x",
  signature: "0x",
  signerAddress: "0x",
  chain: "hedera:testnet",
  hcs: null,
  payment: null,
  createdAt: "2026-12-04T12:00:00.000Z",
});

const cost = {
  costGroupId: "oracle7:0.0.1@5.5",
  pair: "HBAR-USDC" as const,
  oraclePair: "HBAR-USD",
  amountTinybars: "1000000",
  payTo: "0.0.11716440",
  txId: "0.0.1@5.5",
  observedPrice: 0.048,
  fetchedAt: "2026-12-04T12:00:00.000Z",
};

function setup(balances = { balanceUsdc: 10, balanceHbar: 100 }) {
  const db = openSqlite(":memory:");
  const ledger = new LedgerStore(db);
  const receipts = new ReceiptsStore(db);
  const published: string[] = [];
  const batcher = new LedgerBatcher({
    store: ledger,
    publisher: {
      async publishBatch(message) {
        published.push(message);
        await Promise.resolve();
        return { topicId: "0.0.9", sequenceNumber: published.length, transactionId: "0.0.1@9.9" };
      },
    },
  });
  let balance = balances;
  let topUps: number | null = 0;
  const books: BooksService = createBooksService({
    ledger,
    receipts,
    batcher,
    balances: {
      readBalances: async () => balance,
      getHbarPriceUsd: async () => 0.048,
      countTopUpsSinceSeed: async () => topUps,
    },
    explorer: {
      txUrl: (id) => `https://hashscan.test/tx/${id}`,
      topicUrl: (id) => `https://hashscan.test/topic/${id}`,
      mirrorMessageUrl: (topic, seq) => `https://mirror.test/${topic}/${seq}`,
    },
    builderAccounts: ["0.0.9009"],
    initialBasePriceAtomic: "5000",
    network: "hedera:testnet",
    agentAccountId: "0.0.1001",
    hcsLedgerTopicId: "0.0.2002",
    seed: { txId: "0.0.2-1-1", amountHbar: 20, timestamp: "2026-12-04T09:36:51.849Z" },
    now: () => Date.parse("2026-12-04T13:00:00.000Z"),
  });
  return {
    books,
    ledger,
    receipts,
    published,
    setBalance: (next: typeof balances) => (balance = next),
    setTopUps: (next: number | null) => (topUps = next),
  };
}

const sale = (books: BooksService, receiptId: string, buyer: string | null, priceAtomic = "5000") =>
  books.recordSaleRevenue({
    receiptId,
    label: "HBAR-USDC",
    buyerAccountId: buyer,
    priceAtomic,
    asset: "0.0.429274",
    paymentTxId: `0.0.7162784@1.${receiptId}`,
    timestamp: "2026-12-04T12:30:00.000Z",
  });

describe("BooksService", () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it("tags builder wallets and keeps them out of outside profit", async () => {
    sale(ctx.books, "r1", "0.0.500");
    sale(ctx.books, "r2", "0.0.9009");
    sale(ctx.books, "r3", null);
    const { summary, entries } = await ctx.books.getBooks();
    expect(entries.filter((e) => e.isBuilder).map((e) => e.counterparty)).toEqual(["0.0.9009"]);
    expect(summary.paidCallsTotal).toBe(3);
    expect(summary.builderCallsCount).toBe(1);
    expect(summary.outsideCallsCount).toBe(2);
    expect(summary.outsideRevenueUsd).toBeCloseTo(0.01);
    expect(summary.builderRevenueUsd).toBeCloseTo(0.005);
    expect(summary.netOutsideProfitUsd).toBeCloseTo(0.01);
    expect(summary.uniqueOutsidePayers).toBe(2);
  });

  it("amortises one oracle7 cost across two sales and shows positive margin", async () => {
    ctx.receipts.insert(receipt("r1"));
    ctx.receipts.insert(receipt("r2", "DISPUTED"));
    const costEvent = ctx.books.recordOracle7Cost(cost, 0.048);
    expect(costEvent).toMatchObject({ type: "cost", category: "oracle7_quote", asset: "0.0.0", amountAtomic: "1000000" });
    expect(costEvent.amountUsd).toBeCloseTo(0.00048);
    for (const id of ["r1", "r2"]) {
      ctx.books.linkReceiptCostGroups(id, [{ costGroupId: cost.costGroupId } as never]);
      ctx.books.recordHcsAnswerFee({ receiptId: id, txId: `0.0.1001@2.${id}` });
      sale(ctx.books, id, "0.0.500");
    }
    const { marginPerSale, summary } = await ctx.books.getBooks();
    expect(marginPerSale).toHaveLength(2);
    for (const row of marginPerSale) {
      expect(row.allocatedCostUsd).toBeCloseTo(0.00048 / 2 + HCS_SUBMIT_FEE_USD);
      expect(row.marginUsd).toBeCloseTo(0.005 - 0.00024 - 0.0001);
      expect(row.pair).toBe("HBAR-USDC");
      expect(row.paymentHashScanUrl).toMatch(/^https:\/\/hashscan\.test\/tx\//);
    }
    expect(summary.avgMarginPerSaleUsd).toBeCloseTo(0.00466);
    expect(summary.agreementRate).toBe(0.5);
    expect(summary.totalCostsUsd).toBeCloseTo(0.00048 + 2 * HCS_SUBMIT_FEE_USD);
  });

  it("reports the live Mirror Node top-up count, or null when it cannot be verified", async () => {
    expect((await ctx.books.getBooks()).seed?.topUpsSinceSeed).toBe(0);
    ctx.setTopUps(2);
    await ctx.books.evaluatePricing();
    expect((await ctx.books.getBooks()).seed?.topUpsSinceSeed).toBe(2);
    ctx.setTopUps(null);
    await ctx.books.evaluatePricing();
    expect((await ctx.books.getBooks()).seed?.topUpsSinceSeed).toBeNull();
  });

  it("reports the seed, price policy and disputed price", async () => {
    const books = await ctx.books.getBooks();
    expect(books.seed).toMatchObject({
      txId: "0.0.2-1-1",
      amountHbar: 20,
      topUpsSinceSeed: 0,
      hashScanTxUrl: "https://hashscan.test/tx/0.0.2-1-1",
    });
    expect(books.seed?.amountUsdAtCheck).toBeCloseTo(0.96);
    expect(books.hcsLedgerTopicUrl).toBe("https://hashscan.test/topic/0.0.2002");
    expect(books.summary).toMatchObject({ currentBasePriceAtomic: "5000", currentBasePriceUsdc: 0.005, currentDisputedPriceUsdc: 0.0025 });
    expect(books.pricingPolicy.rule).toMatch(/Raise base price 20%/);
  });

  it("raises the price and pauses paid inputs when runway is under 7 days", async () => {
    ctx.books.recordOracle7Cost({ ...cost, amountTinybars: "1000000000" }, 0.1);
    ctx.setBalance({ balanceUsdc: 0.5, balanceHbar: 0 });
    const decision = await ctx.books.evaluatePricing();
    expect(decision).toMatchObject({ action: "raise", nextPriceAtomic: "6000", pausePaidInputs: true });
    expect(ctx.books.getCurrentBasePriceAtomic()).toBe("6000");
    expect(ctx.books.isPaidInputsPaused()).toBe(true);
    expect(ctx.ledger.listPriceChanges()[0]).toMatchObject({ previousPriceAtomic: "5000", newPriceAtomic: "6000" });
    expect((await ctx.books.getBooks()).pricingPolicy.recentChanges).toHaveLength(1);
  });

  it("lowers the price when runway exceeds 30 days with outside demand, and holds in between", async () => {
    ctx.books.recordOracle7Cost(cost, 0.048);
    sale(ctx.books, "r1", "0.0.500");
    ctx.setBalance({ balanceUsdc: 1, balanceHbar: 0 });
    expect(await ctx.books.evaluatePricing()).toMatchObject({ action: "lower", nextPriceAtomic: "4000", pausePaidInputs: false });

    ctx.setBalance({ balanceUsdc: 0.00048 * 15, balanceHbar: 0 });
    expect(await ctx.books.evaluatePricing()).toMatchObject({ action: "hold", changed: false });
    expect(ctx.books.getCurrentBasePriceAtomic()).toBe("4000");
    expect(ctx.ledger.listPriceChanges()).toHaveLength(1);
  });

  it("holds with a transparent reason when only builder sales exist in the window", async () => {
    ctx.books.recordOracle7Cost(cost, 0.048);
    sale(ctx.books, "r1", "0.0.9009");
    ctx.setBalance({ balanceUsdc: 1, balanceHbar: 0 });
    expect(await ctx.books.evaluatePricing()).toMatchObject({
      action: "hold",
      changed: false,
      reason: "no outside demand yet, price held",
    });
    expect(ctx.books.getCurrentBasePriceAtomic()).toBe("5000");
    expect(ctx.ledger.listPriceChanges()).toHaveLength(0);
    const { pricingPolicy } = await ctx.books.getBooks();
    expect(pricingPolicy.lastEvaluation).toMatchObject({ action: "hold", reason: "no outside demand yet, price held" });
    expect(pricingPolicy.rule).toMatch(/floor 0\.003 USDC/);
  });

  it("ignores outside sales older than the pricing window", async () => {
    ctx.books.recordOracle7Cost(cost, 0.048);
    ctx.books.recordSaleRevenue({
      receiptId: "old",
      label: "HBAR-USDC",
      buyerAccountId: "0.0.500",
      priceAtomic: "5000",
      asset: "0.0.429274",
      paymentTxId: "0.0.1@1.1",
      timestamp: "2026-12-04T06:59:00.000Z",
    });
    ctx.setBalance({ balanceUsdc: 1, balanceHbar: 0 });
    expect(await ctx.books.evaluatePricing()).toMatchObject({ action: "hold", reason: "no outside demand yet, price held" });
  });

  it("restores 0.005 USDC at startup when the persisted price is below the floor, once", () => {
    const record = (previous: string, next: string) =>
      ctx.ledger.recordPriceChange({
        previousPriceAtomic: previous,
        newPriceAtomic: next,
        runwayDays: 782.9,
        reason: "autonomous drop",
        createdAt: "2026-12-04T11:00:00.000Z",
      });
    record("5000", "4000");
    record("4000", "3200");
    record("3200", "2560");
    record("2560", "2048");
    const restart = () =>
      createBooksService({
        ledger: ctx.ledger,
        receipts: ctx.receipts,
        batcher: new LedgerBatcher({ store: ctx.ledger, publisher: { publishBatch: async () => ({ topicId: "t", sequenceNumber: 1, transactionId: "x" }) } }),
        balances: { readBalances: async () => ({ balanceUsdc: 0, balanceHbar: 0 }), getHbarPriceUsd: async () => 0.05 },
        explorer: { txUrl: String, topicUrl: String, mirrorMessageUrl: () => "" },
        builderAccounts: [],
        initialBasePriceAtomic: "5000",
        network: "hedera:testnet",
        agentAccountId: "0.0.1",
        hcsLedgerTopicId: "0.0.2",
        now: () => Date.parse("2026-12-04T13:00:00.000Z"),
      });

    expect(restart().getCurrentBasePriceAtomic()).toBe("5000");
    const history = ctx.ledger.listPriceChanges(10);
    expect(history).toHaveLength(5);
    expect(history[0]).toMatchObject({
      previousPriceAtomic: "2048",
      newPriceAtomic: "5000",
      runwayDays: null,
      reason: "Restored base price to 0.005 USDC after setting 0.003 USDC (3000 atomic) margin floor",
      createdAt: "2026-12-04T13:00:00.000Z",
    });
    expect(history.map((h) => h.newPriceAtomic)).toEqual(["5000", "2048", "2560", "3200", "4000"]);

    expect(restart().getCurrentBasePriceAtomic()).toBe("5000");
    expect(ctx.ledger.listPriceChanges(10)).toHaveLength(5);
  });

  it("restores the latest persisted price on restart", () => {
    ctx.ledger.recordPriceChange({
      previousPriceAtomic: "5000",
      newPriceAtomic: "6000",
      runwayDays: 1,
      reason: "test",
      createdAt: "2026-12-04T12:00:00.000Z",
    });
    const restarted = createBooksService({
      ledger: ctx.ledger,
      receipts: ctx.receipts,
      batcher: new LedgerBatcher({ store: ctx.ledger, publisher: { publishBatch: async () => ({ topicId: "t", sequenceNumber: 1, transactionId: "x" }) } }),
      balances: { readBalances: async () => ({ balanceUsdc: 0, balanceHbar: 0 }), getHbarPriceUsd: async () => 0.05 },
      explorer: { txUrl: String, topicUrl: String, mirrorMessageUrl: () => "" },
      builderAccounts: [],
      initialBasePriceAtomic: "5000",
      network: "hedera:testnet",
      agentAccountId: "0.0.1",
      hcsLedgerTopicId: "0.0.2",
    });
    expect(restarted.getCurrentBasePriceAtomic()).toBe("6000");
  });

  it("exports recorded events as CSV and flushes them to HCS", async () => {
    sale(ctx.books, "r1", "0.0.500");
    ctx.books.recordHcsAnswerFee({ receiptId: "r1", txId: "0.0.1001@2.1" });
    const rows = ctx.books.getCsv().split("\r\n");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain("x402_sale");
    expect(rows[2]).toContain("hcs_answer_fee");

    const flushed = await ctx.books.flushLedger();
    expect(flushed?.count).toBe(2);
    expect(ctx.published).toHaveLength(1);
    const entries = (await ctx.books.getBooks()).entries;
    expect(entries.every((e) => e.hcsSequenceNumber === 1)).toBe(true);
    expect(entries[0]?.hcsMirrorMessageUrl).toBe("https://mirror.test/0.0.9/1");
  });
});
