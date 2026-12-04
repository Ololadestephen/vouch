import type { Hono } from "hono";
import { SIGNAL_ENDPOINT } from "../receipts/service.js";
import { InsufficientClassifiersError, InsufficientHeadlinesError } from "../signal/engine.js";
import { SUPPORTED_SIGNAL_ASSETS, parseSignalAsset } from "../signal/types.js";
import { type AnswerRouteDeps, PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER, anchorAnswer, registerPaidEndpoint } from "./shared.js";

export function registerSignalRoute(app: Hono, deps: AnswerRouteDeps): void {
  const { config, signal, receipts, books, view } = deps;

  registerPaidEndpoint(app, SIGNAL_ENDPOINT, deps, async (c, next) => {
    if (!parseSignalAsset(new URL(c.req.url).searchParams.get("asset"))) {
      return c.json({ error: `invalid query: asset must be one of ${SUPPORTED_SIGNAL_ASSETS.join(", ")}` }, 400);
    }
    await next();
  });

  app.get(SIGNAL_ENDPOINT, async (c) => {
    const asset = parseSignalAsset(new URL(c.req.url).searchParams.get("asset"));
    if (!asset) return c.json({ error: "invalid query" }, 400);

    let evaluation;
    try {
      evaluation = await signal.getEvaluation(asset);
    } catch (error) {
      if (error instanceof InsufficientHeadlinesError || error instanceof InsufficientClassifiersError) {
        return c.json({ error: "no verified signal available right now, you were not charged" }, 503);
      }
      throw error;
    }

    const receipt = await receipts.issueSignalReceipt(evaluation);
    anchorAnswer(books, receipt, evaluation.votes);
    const priceAtomic = books.getCurrentBasePriceAtomic();
    c.header(RECEIPT_ID_HEADER, receipt.id);
    c.header(PRICE_ATOMIC_HEADER, priceAtomic);
    return c.json({ ...view.receipt(receipt), priceAtomic, assetToken: config.usdcTokenId });
  });
}
