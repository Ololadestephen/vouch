import { describe, expect, it } from "vitest";
import { ORACLE_GROUP, build, get, paid } from "./test-support/app-fixture.js";

describe("books and adaptive pricing", () => {
  it("records sale revenue, the HCS fee and the oracle7 cost link so /v1/books shows positive margin", async () => {
    const { app, books } = build({ middleware: paid });
    books.recordOracle7Cost(
      {
        costGroupId: ORACLE_GROUP,
        pair: "HBAR-USDC",
        oraclePair: "HBAR-USD",
        amountTinybars: "1000000",
        payTo: "0.0.11716440",
        txId: "0.0.1@5.5",
        observedPrice: 0.048,
        fetchedAt: "2026-12-04T00:00:00.000Z",
      },
      0.048,
    );
    const { body: answer } = await get(app, "/v1/price");
    const { status, body } = await get(app, "/v1/books");
    expect(status).toBe(200);
    expect(body.seed).toMatchObject({ txId: "0.0.2-1796377005-271750865", amountHbar: 20, topUpsSinceSeed: 0 });
    expect(body.summary).toMatchObject({
      paidCallsTotal: 1,
      outsideCallsCount: 1,
      uniqueOutsidePayers: 1,
      currentBasePriceAtomic: "5000",
      paidInputsPaused: false,
    });
    expect(body.summary.netOutsideProfitUsd).toBeCloseTo(0.005 - 0.00048 - 0.0001);
    expect(body.marginPerSale).toHaveLength(1);
    expect(body.marginPerSale[0]).toMatchObject({ receiptId: answer.receiptId, pair: "HBAR-USDC", status: "AGREED" });
    expect(body.marginPerSale[0].marginUsd).toBeGreaterThan(0);
    expect(body.marginPerSale[0].paymentHashScanUrl).toBe(
      "https://hashscan.io/testnet/transaction/0.0.7162784-1796400000-123456789",
    );
    expect(body.cumulativeSeries.length).toBeGreaterThanOrEqual(3);
    expect(body.pricingPolicy.rule).toMatch(/runway/);
    expect(body.entries.map((e: { category: string }) => e.category).sort()).toEqual([
      "hcs_answer_fee",
      "oracle7_quote",
      "x402_sale",
    ]);
  });

  it("exports the books as CSV", async () => {
    const { app } = build({ middleware: paid });
    await get(app, "/v1/price");
    const response = await app.request("/v1/books.csv");
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toContain("vouch-books.csv");
    const lines = (await response.text()).split("\r\n");
    expect(lines[0]).toMatch(/^id,timestamp,type/);
    expect(lines).toHaveLength(3);
  });

  it("quotes the new price after adaptive pricing raises it", async () => {
    const { app, books } = build({ balanceUsdc: 0.001 });
    books.recordOracle7Cost(
      {
        costGroupId: "oracle7:x",
        pair: "HBAR-USDC",
        oraclePair: "HBAR-USD",
        amountTinybars: "10000000000",
        payTo: "0.0.11716440",
        txId: null,
        observedPrice: 0.048,
        fetchedAt: new Date().toISOString(),
      },
      0.048,
    );
    expect((await get(app, "/v1/price")).body.priceAtomic).toBe("5000");
    await books.evaluatePricing();
    expect((await get(app, "/v1/price")).body.priceAtomic).toBe("6000");
    expect((await get(app, "/health")).body).toMatchObject({
      milestone: "M3",
      currentBasePriceAtomic: "6000",
      paidInputsPaused: true,
    });
  });

  it("exposes payment headers over CORS", async () => {
    const { app } = build();
    const response = await app.request("/health", { headers: { Origin: "https://example.com" } });
    const exposed = response.headers.get("Access-Control-Expose-Headers") ?? "";
    expect(exposed).toContain("PAYMENT-REQUIRED");
    expect(exposed).toContain("PAYMENT-RESPONSE");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });
});
