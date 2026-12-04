import type { Hono } from "hono";
import { quoteAtomicFor } from "../pricing/resolver.js";
import { parsePriceQuery } from "../pricing/query.js";
import { InsufficientSourcesError } from "../quorum/engine.js";
import { SUPPORTED_PAIRS } from "../quorum/types.js";
import { PRICE_ENDPOINT } from "../receipts/service.js";
import { type AnswerRouteDeps, PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER, anchorAnswer, registerPaidEndpoint } from "./shared.js";

export function registerPriceRoute(app: Hono, deps: AnswerRouteDeps): void {
  const { config, quorum, quoteQuorum, receipts, books, view } = deps;

  registerPaidEndpoint(app, PRICE_ENDPOINT, deps, async (c, next) => {
    const params = new URL(c.req.url).searchParams;
    if (!parsePriceQuery(params.get("pair"), params.get("toleranceBps"))) {
      return c.json(
        { error: `invalid query: pair must be one of ${SUPPORTED_PAIRS.join(", ")}; toleranceBps an integer 1-1000` },
        400,
      );
    }
    await next();
  });

  app.get(PRICE_ENDPOINT, async (c) => {
    const params = new URL(c.req.url).searchParams;
    const query = parsePriceQuery(params.get("pair"), params.get("toleranceBps"));
    if (!query) return c.json({ error: "invalid query" }, 400);

    let evaluation;
    try {
      evaluation = await quorum.getEvaluation(query.pair, query.toleranceBps);
    } catch (error) {
      if (error instanceof InsufficientSourcesError) {
        return c.json({ error: "no price sources available right now, you were not charged" }, 503);
      }
      throw error;
    }

    const receipt = await receipts.issuePriceReceipt(evaluation);
    anchorAnswer(books, receipt, evaluation.sources);
    const priceAtomic = await quoteAtomicFor({
      quoteQuorum,
      query,
      basePriceAtomic: books.getCurrentBasePriceAtomic(),
    });
    c.header(RECEIPT_ID_HEADER, receipt.id);
    c.header(PRICE_ATOMIC_HEADER, priceAtomic);
    return c.json({ ...view.receipt(receipt), priceAtomic, asset: config.usdcTokenId });
  });
}
