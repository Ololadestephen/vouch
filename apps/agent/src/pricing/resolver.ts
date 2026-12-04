import { InsufficientSourcesError } from "../quorum/engine.js";
import type { QuorumService } from "../quorum/service.js";
import { quotePriceAtomic } from "./pricing.js";
import { type PriceQuery, parsePriceQuery } from "./query.js";

export type PriceQuoteRequest = {
  adapter: { getQueryParam?: (name: string) => string | string[] | undefined };
};

export type PriceQuote = { amount: string; asset: string };

function firstValue(value: string | string[] | undefined): string | null {
  return (Array.isArray(value) ? value[0] : value) ?? null;
}

export async function quoteAtomicFor(input: {
  quoteQuorum: QuorumService;
  query: PriceQuery | null;
  basePriceAtomic: string;
}): Promise<string> {
  if (!input.query) return input.basePriceAtomic;
  try {
    const { status } = await input.quoteQuorum.getEvaluation(input.query.pair, input.query.toleranceBps);
    return quotePriceAtomic({ basePriceAtomic: input.basePriceAtomic, status });
  } catch (error) {
    if (error instanceof InsufficientSourcesError) return input.basePriceAtomic;
    throw error;
  }
}

export function createPriceResolver(input: { getBasePriceAtomic: () => string; asset: string; quoteQuorum: QuorumService }) {
  return async ({ adapter }: PriceQuoteRequest): Promise<PriceQuote> => {
    const basePriceAtomic = input.getBasePriceAtomic();
    const query = parsePriceQuery(
      firstValue(adapter.getQueryParam?.("pair")),
      firstValue(adapter.getQueryParam?.("toleranceBps")),
    );
    const amount = await quoteAtomicFor({ quoteQuorum: input.quoteQuorum, query, basePriceAtomic });
    return { amount, asset: input.asset };
  };
}
