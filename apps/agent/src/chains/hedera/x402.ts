import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { x402HTTPClient } from "@x402/core/client";
import type { SettleResponse } from "@x402/core/types";
import { bazaarResourceServerExtension, declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { ExactHederaScheme } from "@x402/hedera/exact/server";
import type { MiddlewareHandler } from "hono";

export type HederaX402Options = {
  blocky402Url: string;
  agentAccountId: string;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  network: "hedera:testnet";
};

export const PRICE_ROUTE = "GET /v1/price";

export const PRICE_DESCRIPTION = "Verified multi-source market price feed for AI agents (HBAR-USDC, BTC-USD)";

const priceOutputSchema = {
  properties: {
    pair: { type: "string" },
    status: { type: "string", enum: ["AGREED", "DISPUTED", "PENDING"] },
    price: { type: ["number", "null"] },
    stub: { type: "boolean" },
    milestone: { type: "string" },
    notice: { type: "string" },
    timestamp: { type: "string" },
  },
  required: ["pair", "status", "price", "timestamp"],
};

export function createHederaX402Middleware(options: HederaX402Options): MiddlewareHandler {
  const facilitator = new HTTPFacilitatorClient({ url: options.blocky402Url });
  const resourceServer = new x402ResourceServer(facilitator)
    .register("hedera:*", new ExactHederaScheme())
    .registerExtension(bazaarResourceServerExtension);

  return paymentMiddleware(
    {
      [PRICE_ROUTE]: {
        accepts: {
          scheme: "exact",
          network: options.network,
          payTo: options.agentAccountId,
          price: { amount: options.priceUsdcAtomic, asset: options.usdcTokenId },
        },
        description: PRICE_DESCRIPTION,
        mimeType: "application/json",
        extensions: declareDiscoveryExtension({
          input: { pair: "HBAR-USDC" },
          inputSchema: {
            properties: {
              pair: { type: "string", pattern: "^[A-Z0-9]+-[A-Z0-9]+$", description: "Trading pair, e.g. HBAR-USDC" },
            },
          },
          output: {
            example: {
              pair: "HBAR-USDC",
              status: "PENDING",
              price: null,
              stub: true,
              milestone: "M1",
              timestamp: "2026-01-01T00:00:00.000Z",
            },
            schema: priceOutputSchema,
          },
        }),
      },
    },
    resourceServer,
  );
}

export function readSettlement(response: Response, httpClient: x402HTTPClient): SettleResponse {
  return httpClient.getPaymentSettleResponse((name) => response.headers.get(name));
}
