import { describe, expect, it } from "vitest";
import type { AnswerHcsEnvelope } from "./receipts/service.js";
import { hashPayload } from "./signing/signer.js";
import { build, get, paid } from "./test-support/app-fixture.js";
import { signalVote } from "./test-support/signal-fixture.js";
import { parseConfig } from "./config.js";

const failed = (source: string) => ({ source, error: "HTTP 500", fetchedAt: "t" });

describe("GET /v1/signal", () => {
  it("returns a signed, HCS-anchored AGREED signal with Jev's confidence", async () => {
    const { app, published } = build();
    const { status, body, headers } = await get(app, "/v1/signal?asset=HBAR");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      endpoint: "/v1/signal",
      asset: "HBAR",
      stance: "bullish",
      status: "AGREED",
      confidence: 0.9,
      confidenceSource: "jev",
      agreementCount: 2,
      totalVotes: 3,
      priceAtomic: "5000",
      assetToken: "0.0.429274",
    });
    expect(body.headlines[0]).toMatchObject({ title: "Hedera adoption grows", headlineHash: "0xheadline" });
    expect(body.votes).toHaveLength(3);
    expect(body.hcs).toMatchObject({ topicId: "0.0.2001", sequenceNumber: 1 });
    expect(headers.get("X-Vouch-Receipt-Id")).toBe(body.receiptId);
    expect(headers.get("X-Vouch-Price-Atomic")).toBe("5000");
    const envelope = published.get(1) as AnswerHcsEnvelope & { asset: string };
    expect(envelope).toMatchObject({ endpoint: "/v1/signal", asset: "HBAR", stance: "bullish", confidence: 0.9 });
    expect(Buffer.byteLength(JSON.stringify(envelope))).toBeLessThanOrEqual(500);
  });

  it("rejects unsupported assets with 400 before the payment middleware", async () => {
    let paymentCalls = 0;
    const { app } = build({
      middleware: async (c) => {
        paymentCalls += 1;
        return c.json({ error: "payment required" }, 402);
      },
    });
    for (const asset of ["ETH", "SOL", "hbar"]) {
      expect((await app.request(`/v1/signal?asset=${asset}`)).status).toBe(400);
    }
    expect(paymentCalls).toBe(0);
    expect((await app.request("/v1/signal")).status).toBe(402);
    expect(paymentCalls).toBe(1);
  });

  it("returns 503 without charging when fewer than two classifiers succeed", async () => {
    const { app } = build({ signalResults: [failed("a"), failed("b"), signalVote("qwen", "bullish")] });
    const { status, body } = await get(app, "/v1/signal");
    expect(status).toBe(503);
    expect(body.error).toMatch(/not charged/);
  });

  it("verifies a signal receipt end to end and lists it next to price receipts", async () => {
    const { app } = build();
    const { body: signal } = await get(app, "/v1/signal?asset=BTC");
    await get(app, "/v1/price");

    const { body: receipt } = await get(app, `/v1/receipt/${signal.receiptId}`);
    expect(receipt).toMatchObject({ endpoint: "/v1/signal", asset: "BTC", confidence: 0.9 });
    expect(hashPayload(JSON.parse(receipt.payloadJson))).toBe(receipt.payloadHash);

    const { body: verification } = await get(app, `/v1/receipt/${signal.receiptId}/verify`);
    expect(verification).toMatchObject({
      valid: true,
      checks: { payloadHashMatches: true, signatureValid: true, hcsMessageMatches: true },
    });

    expect((await get(app, "/v1/receipts")).body.count).toBe(2);
    const signals = (await get(app, "/v1/receipts?endpoint=/v1/signal")).body;
    expect(signals.count).toBe(1);
    expect(signals.receipts[0]).toMatchObject({ receiptId: signal.receiptId, asset: "BTC" });
    expect((await get(app, "/v1/receipts?endpoint=/v1/price")).body.receipts[0].pair).toBe("HBAR-USDC");
  });

  it("books the sale, the HCS fee and the real classifier costs with positive margin", async () => {
    const { app, books } = build({ middleware: paid });
    for (const [classifier, category, counterparty] of [
      ["jev", "jev_classify", "api.typesafe.ai"],
      ["qwen", "nearai_classify", "cloud-api.near.ai"],
      ["glm", "nearai_classify", "cloud-api.near.ai"],
    ] as const) {
      books.recordClassifierCost({
        costGroupId: `${classifier}:group`,
        provider: classifier === "jev" ? "typesafe" : "nearai",
        category,
        counterparty,
        model: classifier,
        asset: "HBAR",
        usage: { inputTokens: 400, outputTokens: 20 },
        costUsd: 0.00002,
        timestamp: "2026-12-04T10:00:00.000Z",
      });
    }
    const { body: signal } = await get(app, "/v1/signal");
    const { body } = await get(app, "/v1/books");

    const categories = body.entries.map((e: { category: string }) => e.category).sort((a: string, b: string) => a.localeCompare(b));
    expect(categories).toEqual(["hcs_answer_fee", "jev_classify", "nearai_classify", "nearai_classify", "x402_sale"]);
    const sale = body.entries.find((e: { category: string }) => e.category === "x402_sale");
    expect(sale).toMatchObject({ memo: "x402 sale signal HBAR", receiptId: signal.receiptId, counterparty: "0.0.9009" });
    expect(body.entries.find((e: { category: string }) => e.category === "jev_classify")).toMatchObject({
      amountUsd: 0.00002,
      amountAtomic: "420",
      asset: "USD",
      memo: "jev (HBAR, 400in/20out)",
    });
    expect(body.marginPerSale).toHaveLength(1);
    expect(body.marginPerSale[0].allocatedCostUsd).toBeCloseTo(0.0001 + 3 * 0.00002);
    expect(body.marginPerSale[0].marginUsd).toBeCloseTo(0.005 - 0.00016);
    expect(body.marginPerSale[0]).toMatchObject({ pair: "HBAR", receiptId: signal.receiptId });
  });

  it("reports signal configuration without leaking API keys", async () => {
    const { app } = build();
    const configured = parseConfig({ TYPESAFE_API_KEY: "secret-jev", NEARAI_API_KEY: "" });
    expect({ jev: Boolean(configured.typesafeApiKey), nearai: Boolean(configured.nearaiApiKey) }).toEqual({
      jev: true,
      nearai: false,
    });
    const text = JSON.stringify((await get(app, "/health")).body);
    expect(text).not.toContain("secret-jev");
    expect((await get(app, "/health")).body.signalConfigured).toEqual({ jev: false, nearai: false });
  });
});
