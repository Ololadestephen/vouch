import { describe, expect, it } from "vitest";
import type { MiddlewareHandler } from "hono";
import { createAgentApp } from "./app.js";
import { parseConfig } from "./config.js";
import { evaluatePriceQuorum } from "./quorum/engine.js";
import { InsufficientSourcesError } from "./quorum/engine.js";
import type { QuorumService } from "./quorum/service.js";
import type { RawPriceSample, SupportedPair } from "./quorum/types.js";
import { type AnswerHcsEnvelope, createReceiptService } from "./receipts/service.js";
import { createEcdsaSigner, hashPayload } from "./signing/signer.js";
import { ReceiptsStore } from "./storage/receipts-db.js";

const config = parseConfig({
  AGENT_ACCOUNT_ID: "0.0.1001",
  HCS_ANSWERS_TOPIC_ID: "0.0.2001",
  HCS_LEDGER_TOPIC_ID: "0.0.2002",
});

const PRIVATE_KEY = "11".repeat(32);

const sample = (source: string, value: number): RawPriceSample => ({
  source,
  value,
  fetchedAt: "2026-12-04T00:00:00.000Z",
  sourceHash: `0x${source}`,
});

function build(options: { values?: number[]; middleware?: MiddlewareHandler } = {}) {
  const values = options.values ?? [0.1, 0.1001, 0.0999];
  const published = new Map<number, AnswerHcsEnvelope>();
  const quorum: QuorumService = {
    async getEvaluation(pair: SupportedPair, toleranceBps: number) {
      return evaluatePriceQuorum({
        pair,
        samples: values.map((value, i) => sample(`s${i}`, value)),
        tolerancePct: toleranceBps / 10_000,
      });
    },
  };
  const receipts = createReceiptService({
    store: new ReceiptsStore(":memory:"),
    signer: createEcdsaSigner(PRIVATE_KEY),
    publisher: {
      async publishAnswer(envelope) {
        const sequenceNumber = published.size + 1;
        published.set(sequenceNumber, envelope);
        return { topicId: "0.0.2001", sequenceNumber, transactionId: `0.0.1001@1796400000.00000000${sequenceNumber}` };
      },
    },
    chain: "hedera:testnet",
    agentAccountId: "0.0.1001",
  });
  const app = createAgentApp({
    config,
    quorum,
    receipts,
    x402Middleware: options.middleware ?? (async (_c, next) => next()),
    fetchHcsMessage: async (_topic, sequence) => {
      const envelope = published.get(sequence);
      return envelope && { message: JSON.stringify(envelope), consensusTimestamp: "1796400001.000000000" };
    },
  });
  return { app, published, quorum };
}

const get = async (app: ReturnType<typeof build>["app"], path: string) => {
  const response = await app.request(path);
  return { status: response.status, body: await response.json(), headers: response.headers };
};

describe("free endpoints", () => {
  const { app } = build();

  it("reports health with the M2 milestone and supported pairs", async () => {
    const { body } = await get(app, "/health");
    expect(body).toMatchObject({
      status: "ok",
      milestone: "M2",
      supportedPairs: ["HBAR-USDC", "BTC-USD"],
      agentAccountId: "0.0.1001",
      hcsAnswersTopicId: "0.0.2001",
    });
  });

  it("serves an A2A agent card", async () => {
    const { body } = await get(app, "/.well-known/agent.json");
    expect(body.name).toBe("Vouch");
    expect(body.x402.payTo).toBe("0.0.1001");
    expect(body.skills.map((s: { id: string }) => s.id)).toEqual(["price", "receipt"]);
  });

  it("serves a UCP manifest declaring the Hedera x402 payment handler", async () => {
    const { body } = await get(app, "/.well-known/ucp");
    expect(body.ucp.version).toBe("2026-08-25");
    expect(body.ucp.payment_handlers["dev.x402.hedera"][0].config.network).toBe("hedera:testnet");
    expect(body.ucp.services["dev.vouch.market_data"]).toEqual([
      { version: "2026-08-25", transport: "rest", endpoint: "http://localhost:4021/v1/price" },
      { version: "2026-08-25", transport: "a2a", endpoint: "http://localhost:4021/.well-known/agent.json" },
    ]);
  });
});

describe("GET /v1/price", () => {
  it("returns a signed, HCS-anchored AGREED answer", async () => {
    const { app, published } = build();
    const { status, body, headers } = await get(app, "/v1/price?pair=HBAR-USDC");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      endpoint: "/v1/price",
      pair: "HBAR-USDC",
      status: "AGREED",
      price: 0.1,
      priceAtomic: "5000",
      asset: "0.0.429274",
      chain: "hedera:testnet",
    });
    expect(body.sources).toHaveLength(3);
    expect(body.payloadHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(body.signerAddress).toBe(createEcdsaSigner(PRIVATE_KEY).address);
    expect(body.hcs).toMatchObject({ topicId: "0.0.2001", sequenceNumber: 1 });
    expect(body.hcs.hashScanTopicUrl).toBe("https://hashscan.io/testnet/topic/0.0.2001");
    expect(body.receiptUrl).toBe(`http://localhost:4021/v1/receipt/${body.receiptId}`);
    expect(headers.get("X-Vouch-Receipt-Id")).toBe(body.receiptId);
    expect(headers.get("X-Vouch-Price-Atomic")).toBe("5000");
    expect(published.get(1)?.payloadHash).toBe(body.payloadHash);
  });

  it("returns a DISPUTED answer at half price", async () => {
    const { app } = build({ values: [0.08, 0.1, 0.12] });
    const { body } = await get(app, "/v1/price?pair=BTC-USD&toleranceBps=100");
    expect(body).toMatchObject({ pair: "BTC-USD", status: "DISPUTED", priceAtomic: "2500", tolerancePct: 0.01 });
  });

  it("rejects unsupported pairs and bad tolerance with 400 before the payment middleware", async () => {
    let paymentCalls = 0;
    const { app } = build({
      middleware: async (c) => {
        paymentCalls += 1;
        return c.json({ error: "payment required" }, 402);
      },
    });
    for (const query of ["pair=ETH-USD", "pair=SOL-USD", "pair=hbar-usdc", "toleranceBps=0", "toleranceBps=1001", "toleranceBps=x"]) {
      expect((await app.request(`/v1/price?${query}`)).status).toBe(400);
    }
    expect(paymentCalls).toBe(0);
    expect((await app.request("/v1/price")).status).toBe(402);
    expect(paymentCalls).toBe(1);
  });

  it("returns 503 when no source responds", async () => {
    const { app, quorum } = build();
    quorum.getEvaluation = async () => {
      throw new InsufficientSourcesError("none");
    };
    const { status, body } = await get(app, "/v1/price");
    expect(status).toBe(503);
    expect(body.error).toMatch(/not charged/);
  });
});

describe("receipts", () => {
  const settlement = Buffer.from(
    JSON.stringify({ success: true, transaction: "0.0.7162784@1796400000.123456789", payer: "0.0.9009", network: "hedera:testnet" }),
  ).toString("base64");
  const paid: MiddlewareHandler = async (c, next) => {
    await next();
    c.header("PAYMENT-RESPONSE", settlement);
  };

  it("attaches the settled payment and serves the receipt", async () => {
    const { app } = build({ middleware: paid });
    const { body: answer } = await get(app, "/v1/price");
    const { status, body } = await get(app, `/v1/receipt/${answer.receiptId}`);
    expect(status).toBe(200);
    expect(body.payment).toMatchObject({
      paymentTxId: "0.0.7162784@1796400000.123456789",
      buyerAccountId: "0.0.9009",
      priceAtomic: "5000",
      hashScanTxUrl: "https://hashscan.io/testnet/transaction/0.0.7162784-1796400000-123456789",
    });
    expect(body.hcs.mirrorMessageUrl).toContain("/api/v1/topics/0.0.2001/messages/1");
    expect(typeof body.createdAt).toBe("string");
    expect(hashPayload(JSON.parse(body.payloadJson))).toBe(body.payloadHash);
  });

  it("returns 404 for unknown receipts", async () => {
    const { app } = build();
    expect((await app.request("/v1/receipt/nope")).status).toBe(404);
    expect((await app.request("/v1/receipt/nope/verify")).status).toBe(404);
  });

  it("verifies a receipt against the HCS message", async () => {
    const { app } = build();
    const { body: answer } = await get(app, "/v1/price");
    const { body } = await get(app, `/v1/receipt/${answer.receiptId}/verify`);
    expect(body).toMatchObject({
      valid: true,
      checks: { payloadHashMatches: true, signatureValid: true, hcsMessageMatches: true },
      hcsConsensusTimestamp: "1796400001.000000000",
      hashScanTopicUrl: "https://hashscan.io/testnet/topic/0.0.2001",
    });
  });

  it("fails verification when the HCS message differs or is missing", async () => {
    const { app, published } = build();
    const { body: answer } = await get(app, "/v1/price");
    const original = published.get(1) as AnswerHcsEnvelope;
    published.set(1, { ...original, payloadHash: `0x${"0".repeat(64)}` });
    const tampered = (await get(app, `/v1/receipt/${answer.receiptId}/verify`)).body;
    expect(tampered.valid).toBe(false);
    expect(tampered.checks.hcsMessageMatches).toBe(false);
    expect(tampered.checks.signatureValid).toBe(true);

    published.delete(1);
    const missing = (await get(app, `/v1/receipt/${answer.receiptId}/verify`)).body;
    expect(missing.valid).toBe(false);
    expect(missing.hcsConsensusTimestamp).toBeNull();
  });

  it("lists receipts with filters", async () => {
    const { app } = build({ middleware: paid });
    await get(app, "/v1/price");
    await get(app, "/v1/price?pair=BTC-USD");
    const listed = (await get(app, "/v1/receipts")).body;
    expect(listed.count).toBe(2);
    expect(listed.receipts[0]).toMatchObject({
      payment: { buyerAccountId: "0.0.9009", priceAtomic: "5000" },
      createdAt: expect.any(String),
    });
    expect((await get(app, "/v1/receipts?buyer=0.0.9009&limit=1")).body.count).toBe(1);
    expect((await get(app, "/v1/receipts?status=DISPUTED")).body.count).toBe(0);
    expect((await get(app, "/v1/receipts?endpoint=/v1/signal")).body.count).toBe(0);
    expect((await get(app, "/v1/receipts?status=BAD")).status).toBe(400);
  });
});
