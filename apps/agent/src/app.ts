import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import type { AgentConfig } from "./config.js";
import { PRICE_DESCRIPTION } from "./chains/hedera/x402.js";

const PAIR_PATTERN = /^[A-Z0-9]+-[A-Z0-9]+$/;
const DEFAULT_PAIR = "HBAR-USDC";
const MILESTONE = "M1";
const UCP_VERSION = "2026-08-25";

export type AgentAppOptions = {
  config: AgentConfig;
  x402Middleware: MiddlewareHandler;
};

export function createAgentApp({ config, x402Middleware }: AgentAppOptions): Hono {
  const app = new Hono();
  const priceUrl = `${config.publicBaseUrl}/v1/price`;
  const hedera = {
    network: config.network,
    accountId: config.agentAccountId ?? null,
    hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
    hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
  };
  const paymentTerms = {
    version: 2,
    scheme: "exact",
    network: config.network,
    asset: config.usdcTokenId,
    priceAtomic: config.priceUsdcAtomic,
    payTo: config.agentAccountId ?? null,
    facilitator: config.blocky402Url,
  };

  app.get("/health", (c) =>
    c.json({
      status: "ok",
      milestone: MILESTONE,
      network: config.network,
      agentAccountId: config.agentAccountId ?? null,
      usdcTokenId: config.usdcTokenId,
      priceUsdcAtomic: config.priceUsdcAtomic,
      hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
      hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
    }),
  );

  app.get("/.well-known/agent.json", (c) =>
    c.json({
      name: "Vouch",
      description:
        "An AI agent on Hedera that sells checked market data to other agents over x402 and keeps public books.",
      url: config.publicBaseUrl,
      version: "0.1.0",
      capabilities: { streaming: false, pushNotifications: false },
      defaultInputModes: ["application/json"],
      defaultOutputModes: ["application/json"],
      skills: [
        {
          id: "price",
          name: "Verified price feed",
          description: PRICE_DESCRIPTION,
          tags: ["market-data", "price", "hedera", "x402"],
          endpoint: priceUrl,
          status: "stub (M1): live quorum lands in M2",
        },
      ],
      x402: paymentTerms,
      hedera,
    }),
  );

  app.get("/.well-known/ucp", (c) =>
    c.json({
      ucp: {
        version: UCP_VERSION,
        services: {
          "dev.vouch.market_data": [
            { version: UCP_VERSION, transport: "rest", endpoint: priceUrl },
            { version: UCP_VERSION, transport: "a2a", endpoint: `${config.publicBaseUrl}/.well-known/agent.json` },
          ],
        },
        capabilities: {
          "dev.vouch.market_data.price": [{ version: UCP_VERSION, status: "stub" }],
        },
        payment_handlers: {
          "dev.x402.hedera": [
            {
              id: "x402-hedera",
              version: "2",
              config: {
                scheme: "exact",
                network: config.network,
                asset: config.usdcTokenId,
                pay_to: config.agentAccountId ?? null,
                facilitator: config.blocky402Url,
              },
            },
          ],
        },
      },
    }),
  );

  app.use("/v1/price", x402Middleware);
  app.get("/v1/price", (c) => {
    const pair = new URL(c.req.url).searchParams.get("pair") ?? DEFAULT_PAIR;
    if (!PAIR_PATTERN.test(pair)) {
      return c.json({ error: "invalid pair, expected e.g. HBAR-USDC" }, 400);
    }
    return c.json({
      pair,
      status: "PENDING",
      price: null,
      stub: true,
      milestone: MILESTONE,
      notice: "M1 x402 payment plumbing verified; live 3-source quorum lands in M2",
      timestamp: new Date().toISOString(),
    });
  });

  return app;
}
