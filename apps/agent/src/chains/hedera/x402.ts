import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { HTTPFacilitatorClient, type HTTPRequestContext } from "@x402/core/server";
import type { x402HTTPClient } from "@x402/core/client";
import type { SettleResponse } from "@x402/core/types";
import { bazaarResourceServerExtension, declareDiscoveryExtension } from "@x402/extensions/bazaar";
import { ExactHederaScheme } from "@x402/hedera/exact/server";
import type { MiddlewareHandler } from "hono";
import { SUPPORTED_PAIRS } from "../../quorum/types.js";
import { tryParseJson } from "../../util/json.js";
import type { HederaNetwork } from "./client.js";
import { SUPPORTED_SIGNAL_ASSETS } from "../../signal/types.js";

export type ResolvedPrice = { amount: string; asset: string };

export type HederaX402Options = {
  blocky402Url: string;
  agentAccountId: string;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  network: "hedera:testnet";
  publicBaseUrl: string;
  resolvePrice?: (context: HTTPRequestContext) => Promise<ResolvedPrice>;
  resolveSignalPrice?: (context: HTTPRequestContext) => Promise<ResolvedPrice>;
  mainnet?: {
    blocky402Url: string;
    agentAccountId: string;
    usdcTokenId: string;
    resolvePrice?: (context: HTTPRequestContext) => Promise<ResolvedPrice>;
    resolveSignalPrice?: (context: HTTPRequestContext) => Promise<ResolvedPrice>;
  };
};

export function detectRequestedHederaNetwork(header: string | undefined): HederaNetwork {
  if (!header) return "hedera:testnet";
  try {
    const decoded = tryParseJson(Buffer.from(header, "base64").toString("utf8")) as { accepted?: { network?: string } } | null;
    return decoded?.accepted?.network === "hedera:mainnet" ? "hedera:mainnet" : "hedera:testnet";
  } catch {
    return "hedera:testnet";
  }
}

export const PRICE_ROUTE = "GET /v1/price";
export const SIGNAL_ROUTE = "GET /v1/signal";

export const SIGNAL_DESCRIPTION =
  "Verified news sentiment signal for AI agents (HBAR, BTC): 3 headline feeds, TypeSafe Jev + 2 NEAR AI models, 2-of-3 quorum";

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

const signalOutputSchema = {
  properties: {
    receiptId: { type: "string" },
    asset: { type: "string", enum: [...SUPPORTED_SIGNAL_ASSETS] },
    stance: { type: "string", enum: ["bullish", "bearish", "neutral"] },
    status: { type: "string", enum: ["AGREED", "DISPUTED"] },
    confidence: { type: "number" },
    confidenceSource: { type: "string", enum: ["jev", "vote_ratio"] },
    headlines: { type: "array" },
    votes: { type: "array" },
    payloadHash: { type: "string" },
    signature: { type: "string" },
    hcs: { type: "object" },
    receiptUrl: { type: "string" },
  },
  required: ["receiptId", "asset", "stance", "status", "confidence", "votes", "payloadHash", "signature", "hcs"],
};

export function createHederaX402Middleware(options: HederaX402Options): MiddlewareHandler {
  const facilitators = [
    new HTTPFacilitatorClient({ url: options.blocky402Url }),
    ...(options.mainnet ? [new HTTPFacilitatorClient({ url: options.mainnet.blocky402Url })] : []),
  ];
  const resourceServer = new x402ResourceServer(facilitators)
    .register("hedera:*", new ExactHederaScheme())
    .registerExtension(bazaarResourceServerExtension);
  const staticPrice: ResolvedPrice = { amount: options.priceUsdcAtomic, asset: options.usdcTokenId };
  const accepts = (
    testnetPrice: HederaX402Options["resolvePrice"],
    mainnetPrice: ((context: HTTPRequestContext) => Promise<ResolvedPrice>) | undefined,
  ) => {
    const testnet = {
      scheme: "exact" as const,
      network: options.network,
      payTo: options.agentAccountId,
      price: testnetPrice ?? staticPrice,
    };
    if (!options.mainnet) return testnet;
    const mainnetStatic: ResolvedPrice = { amount: options.priceUsdcAtomic, asset: options.mainnet.usdcTokenId };
    return [
      testnet,
      {
        scheme: "exact" as const,
        network: "hedera:mainnet" as const,
        payTo: options.mainnet.agentAccountId,
        price: mainnetPrice ?? mainnetStatic,
      },
    ];
  };

  return paymentMiddleware(
    {
      [PRICE_ROUTE]: {
        accepts: accepts(options.resolvePrice, options.mainnet?.resolvePrice),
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
      [SIGNAL_ROUTE]: {
        accepts: accepts(options.resolveSignalPrice, options.mainnet?.resolveSignalPrice),
        resource: `${options.publicBaseUrl}/v1/signal`,
        description: SIGNAL_DESCRIPTION,
        mimeType: "application/json",
        extensions: declareDiscoveryExtension({
          input: { asset: "HBAR" },
          inputSchema: {
            properties: {
              asset: { type: "string", enum: [...SUPPORTED_SIGNAL_ASSETS], description: "Crypto asset" },
            },
          },
          output: { schema: signalOutputSchema },
        }),
      },
    },
    resourceServer,
  );
}

export function readSettlement(response: Response, httpClient: x402HTTPClient): SettleResponse {
  return httpClient.getPaymentSettleResponse((name) => response.headers.get(name));
}
