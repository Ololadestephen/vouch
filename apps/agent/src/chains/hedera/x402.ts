import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { HTTPFacilitatorClient, type HTTPRequestContext } from "@x402/core/server";
import type { x402HTTPClient } from "@x402/core/client";
import type { SettleResponse } from "@x402/core/types";
import { bazaarResourceServerExtension, declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { ExactHederaScheme } from "@x402/hedera/exact/server";
import type { MiddlewareHandler } from "hono";
import { SUPPORTED_PAIRS } from "../../quorum/types.js";

export type ResolvedPrice = { amount: string; asset: string };

export type HederaX402Options = {
  blocky402Url: string;
  agentAccountId: string;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  network: "hedera:testnet";
  publicBaseUrl: string;
  resolvePrice?: (context: HTTPRequestContext) => Promise<ResolvedPrice>;
};

export const PRICE_ROUTE = "GET /v1/price";

export const PRICE_DESCRIPTION = "Verified multi-source market price feed for AI agents (HBAR-USDC, BTC-USD)";

const priceOutputSchema = {
  properties: {
    receiptId: { type: "string" },
    pair: { type: "string", enum: [...SUPPORTED_PAIRS] },
    price: { type: "number" },
    status: { type: "string", enum: ["AGREED", "DISPUTED"] },
    spreadPct: { type: "number" },
    tolerancePct: { type: "number" },
    sources: { type: "array" },
    failedSources: { type: "array" },
    timestamp: { type: "string" },
    payloadHash: { type: "string" },
    signature: { type: "string" },
    signerAddress: { type: "string" },
    hcs: { type: "object" },
    receiptUrl: { type: "string" },
  },
  required: ["receiptId", "pair", "price", "status", "sources", "payloadHash", "signature", "hcs"],
};

export function createHederaX402Middleware(options: HederaX402Options): MiddlewareHandler {
  const facilitator = new HTTPFacilitatorClient({ url: options.blocky402Url });
  const resourceServer = new x402ResourceServer(facilitator)
    .register("hedera:*", new ExactHederaScheme())
    .registerExtension(bazaarResourceServerExtension);
  const staticPrice: ResolvedPrice = { amount: options.priceUsdcAtomic, asset: options.usdcTokenId };

  return paymentMiddleware(
    {
      [PRICE_ROUTE]: {
        accepts: {
          scheme: "exact",
          network: options.network,
          payTo: options.agentAccountId,
          price: options.resolvePrice ?? staticPrice,
        },
        resource: `${options.publicBaseUrl}/v1/price`,
        description: PRICE_DESCRIPTION,
        mimeType: "application/json",
        extensions: declareDiscoveryExtension({
          input: { pair: "HBAR-USDC" },
          inputSchema: {
            properties: {
              pair: { type: "string", enum: [...SUPPORTED_PAIRS], description: "Trading pair" },
              toleranceBps: {
                type: "integer",
                minimum: 1,
                maximum: 1000,
                description: "Agreement tolerance in basis points (default 50)",
              },
            },
          },
          output: { schema: priceOutputSchema },
        }),
      },
    },
    resourceServer,
  );
}

export function readSettlement(response: Response, httpClient: x402HTTPClient): SettleResponse {
  return httpClient.getPaymentSettleResponse((name) => response.headers.get(name));
}
