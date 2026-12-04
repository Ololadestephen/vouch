import { describe, expect, it } from "vitest";
import type { MiddlewareHandler } from "hono";
import { createAgentApp } from "./app.js";
import { parseConfig } from "./config.js";

const config = parseConfig({
  AGENT_ACCOUNT_ID: "0.0.1001",
  HCS_ANSWERS_TOPIC_ID: "0.0.2001",
  HCS_LEDGER_TOPIC_ID: "0.0.2002",
});

const requirePayment: MiddlewareHandler = async (c) => c.json({ error: "payment required" }, 402);
const allowAll: MiddlewareHandler = async (_c, next) => next();

describe("agent app", () => {
  const open = createAgentApp({ config, x402Middleware: allowAll });

  it("reports health with the M1 milestone", async () => {
    const body = await (await open.request("/health")).json();
    expect(body).toMatchObject({
      status: "ok",
      milestone: "M1",
      network: "hedera:testnet",
      agentAccountId: "0.0.1001",
      usdcTokenId: "0.0.429274",
      priceUsdcAtomic: "1000",
      hcsAnswersTopicId: "0.0.2001",
      hcsLedgerTopicId: "0.0.2002",
    });
  });

  it("serves an A2A agent card", async () => {
    const card = await (await open.request("/.well-known/agent.json")).json();
    expect(card.name).toBe("Vouch");
    expect(card.x402.payTo).toBe("0.0.1001");
    expect(card.hedera.hcsLedgerTopicId).toBe("0.0.2002");
    expect(card.skills[0].endpoint).toBe("http://localhost:4021/v1/price");
  });

  it("serves a UCP manifest declaring the Hedera x402 payment handler", async () => {
    const { ucp } = await (await open.request("/.well-known/ucp")).json();
    expect(ucp.version).toBe("2026-08-25");
    expect(ucp.payment_handlers["dev.x402.hedera"][0].config.network).toBe("hedera:testnet");
    expect(ucp.services["dev.vouch.market_data"]).toEqual([
      { version: "2026-08-25", transport: "rest", endpoint: "http://localhost:4021/v1/price" },
      { version: "2026-08-25", transport: "a2a", endpoint: "http://localhost:4021/.well-known/agent.json" },
    ]);
  });

  it("returns an honest stub price with the default pair", async () => {
    const body = await (await open.request("/v1/price")).json();
    expect(body).toMatchObject({
      pair: "HBAR-USDC",
      status: "PENDING",
      price: null,
      stub: true,
      milestone: "M1",
    });
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });

  it("rejects malformed pairs with 400", async () => {
    for (const pair of ["hbar-usdc", "HBAR", "HBAR_USDC", "HBAR-USDC-X"]) {
      expect((await open.request(`/v1/price?pair=${pair}`)).status).toBe(400);
    }
    expect((await open.request("/v1/price?pair=BTC-USD")).status).toBe(200);
  });

  it("blocks /v1/price behind the payment middleware but leaves free routes open", async () => {
    const paywalled = createAgentApp({ config, x402Middleware: requirePayment });
    expect((await paywalled.request("/v1/price")).status).toBe(402);
    expect((await paywalled.request("/health")).status).toBe(200);
  });
});
