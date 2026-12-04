import type { MiddlewareHandler } from "hono";
import type { BooksService } from "../books/types.js";
import { createHederaX402Middleware } from "../chains/hedera/x402.js";
import type { AgentConfig } from "../config.js";
import { createPriceResolver } from "../pricing/resolver.js";
import type { QuorumService } from "../quorum/service.js";

export function createX402Wiring(input: {
  config: AgentConfig;
  agentAccountId: string;
  books: BooksService;
  quoteQuorum: QuorumService;
}): MiddlewareHandler {
  const { config, agentAccountId, books, quoteQuorum } = input;
  return createHederaX402Middleware({
    blocky402Url: config.blocky402Url,
    agentAccountId,
    usdcTokenId: config.usdcTokenId,
    priceUsdcAtomic: config.priceUsdcAtomic,
    network: config.network,
    publicBaseUrl: config.publicBaseUrl,
    resolveSignalPrice: async () => ({ amount: books.getCurrentBasePriceAtomic(), asset: config.usdcTokenId }),
    resolvePrice: createPriceResolver({
      getBasePriceAtomic: () => books.getCurrentBasePriceAtomic(),
      asset: config.usdcTokenId,
      quoteQuorum,
    }),
  });
}
