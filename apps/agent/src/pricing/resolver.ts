import type { QuorumService } from "../quorum/service.js";
import { InsufficientSourcesError } from "../quorum/engine.js";
import { quotePriceAtomic } from "./pricing.js";
import { parsePriceQuery } from "./query.js";

export type PriceQuoteRequest = {
  adapter: { getQueryParam?: (name: string) => string | string[] | undefined };
};

export type PriceQuote = { amount: string; asset: string };

function firstValue(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

export function createPriceResolver(input: { getBasePriceAtomic: () => string; asset: string; quorum: QuorumService }) {
  return async ({ adapter }: PriceQuoteRequest): Promise<PriceQuote> => {
    const basePriceAtomic = input.getBasePriceAtomic();
    const fallback: PriceQuote = { amount: basePriceAtomic, asset: input.asset };
    const query = parsePriceQuery(
      firstValue(adapter.getQueryParam?.("pair")),
      firstValue(adapter.getQueryParam?.("toleranceBps")),
    );
    if (!query) return fallback;
    try {
      const evaluation = await input.quorum.getEvaluation(query.pair, query.toleranceBps);
      const amount = quotePriceAtomic({ basePriceAtomic, status: evaluation.status });
      return { amount, asset: input.asset };
    } catch (error) {
      if (error instanceof InsufficientSourcesError) return fallback;
      throw error;
    }
  };
}
