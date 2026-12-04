import type { Context, Hono, MiddlewareHandler } from "hono";
import { quoteAtomicFor } from "../pricing/resolver.js";
import { parsePriceQuery } from "../pricing/query.js";
import { InsufficientSourcesError } from "../quorum/engine.js";
import { SUPPORTED_PAIRS } from "../quorum/types.js";
import { PRICE_ENDPOINT } from "../receipts/service.js";
import { createTachiPaymentMiddleware, tachiPaymentFor } from "../chains/tachi/middleware.js";
import { signTachiAnswer, tachiPaymentView } from "./tachi.js";
import { NETWORK_HEADER } from "../wiring/rail.js";
import { type AnswerRouteDeps, PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER, anchorAnswer, railFor, registerPaidEndpoint } from "./shared.js";

const TACHI_CHAIN = "tachi";
const BTC_PAIR = "BTC-USD";

const chainOf = (c: Context): string => new URL(c.req.url).searchParams.get("chain") ?? "hedera";

export function registerPriceRoute(app: Hono, deps: AnswerRouteDeps): void {
  const { quoteQuorum, books, tachi } = deps;

  const tachiMiddleware: MiddlewareHandler = tachi
    ? createTachiPaymentMiddleware(tachi, (c) => {
        const params = new URL(c.req.url).searchParams;
        const query = parsePriceQuery(params.get("pair"), params.get("toleranceBps"));
        return quoteAtomicFor({
          quoteQuorum,
          query: query ?? { pair: BTC_PAIR, toleranceBps: 50 },
          basePriceAtomic: books.getCurrentBasePriceAtomic(),
        });
      })
    : async (c) => c.json({ error: "Tachi Signet billing is not available" }, 503);

  registerPaidEndpoint(
    app,
    PRICE_ENDPOINT,
    deps,
    async (c, next) => {
    const params = new URL(c.req.url).searchParams;
    const chain = chainOf(c);
    if (chain !== "hedera" && chain !== TACHI_CHAIN) {
      return c.json({ error: "invalid query: chain must be hedera or tachi" }, 400);
    }
    if (chain === TACHI_CHAIN && params.get("pair") !== BTC_PAIR) {
      return c.json({ error: "invalid query: only BTC-USD is sold on Tachi Signet" }, 400);
    }
    if (!parsePriceQuery(params.get("pair"), params.get("toleranceBps"))) {
      return c.json(
        { error: `invalid query: pair must be one of ${SUPPORTED_PAIRS.join(", ")}; toleranceBps an integer 1-1000` },
        400,
      );
    }
    await next();
    },
    { when: (c) => chainOf(c) === TACHI_CHAIN, middleware: tachiMiddleware },
  );

  app.get(PRICE_ENDPOINT, async (c) => {
    const params = new URL(c.req.url).searchParams;
    const query = parsePriceQuery(params.get("pair"), params.get("toleranceBps"));
    if (!query) return c.json({ error: "invalid query" }, 400);

    const rail = railFor(deps, c);
    let evaluation;
    try {
      evaluation = await rail.quorum.getEvaluation(query.pair, query.toleranceBps);
    } catch (error) {
      if (error instanceof InsufficientSourcesError) {
        return c.json({ error: "no price sources available right now, you were not charged" }, 503);
      }
      throw error;
    }

    const tachiPayment = tachiPaymentFor(c);
    if (tachi && tachiPayment && chainOf(c) === TACHI_CHAIN) {
      const signed = await signTachiAnswer(tachi, { endpoint: PRICE_ENDPOINT, ...evaluation }, tachiPayment);
      return c.json({
        receiptId: tachiPayment.challengeId,
        endpoint: PRICE_ENDPOINT,
        chain: "tachi:signet",
        ...evaluation,
        payloadHash: signed.payloadHash,
        signature: signed.signature,
        signerAddress: signed.signerAddress,
        tachiPayment: tachiPaymentView(tachiPayment),
      });
    }

    const receipt = await rail.receipts.issuePriceReceipt(evaluation, rail.priceNotice);
    anchorAnswer(rail.books, receipt, evaluation.sources);
    const priceAtomic = await quoteAtomicFor({
      quoteQuorum: rail.quoteQuorum,
      query,
      basePriceAtomic: rail.books.getCurrentBasePriceAtomic(),
    });
    c.header(RECEIPT_ID_HEADER, receipt.id);
    c.header(PRICE_ATOMIC_HEADER, priceAtomic);
    c.header(NETWORK_HEADER, rail.network);
    return c.json({ ...rail.view.receipt(receipt), priceAtomic, asset: rail.usdcTokenId });
  });
}
