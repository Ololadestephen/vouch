import type { MiddlewareHandler } from "hono";
import type { BooksService } from "../books/types.js";
import { createHederaX402Middleware } from "../chains/hedera/x402.js";
import type { AgentConfig } from "../config.js";
import { createPriceResolver } from "../pricing/resolver.js";
import type { QuorumService } from "../quorum/service.js";
import type { HederaRail } from "./rail.js";

export function createX402Wiring(input: {
  config: AgentConfig;
  agentAccountId: string;
  books: BooksService;
  quoteQuorum: QuorumService;
  mainnet?: HederaRail;
}): MiddlewareHandler {
  const { config, agentAccountId, books, quoteQuorum, mainnet } = input;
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
    mainnet: mainnet && {
      blocky402Url: config.mainnetBlocky402Url,
      agentAccountId: mainnet.agentAccountId,
      usdcTokenId: mainnet.usdcTokenId,
      resolveSignalPrice: async () => ({ amount: mainnet.books.getCurrentBasePriceAtomic(), asset: mainnet.usdcTokenId }),
      resolvePrice: createPriceResolver({
        getBasePriceAtomic: () => mainnet.books.getCurrentBasePriceAtomic(),
        asset: mainnet.usdcTokenId,
        quoteQuorum,
      }),
    },
  });
}
