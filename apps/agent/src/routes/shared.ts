import { x402Client, x402HTTPClient } from "@x402/core/client";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { readSettlement } from "../chains/hedera/x402.js";
import type { BooksService } from "../books/types.js";
import type { AgentConfig } from "../config.js";
import type { QuorumService } from "../quorum/service.js";
import type { createReceiptView } from "../receipt-view.js";
import { type ReceiptService, SIGNAL_ENDPOINT } from "../receipts/service.js";
import type { SignalService } from "../signal/service.js";
import { createIdempotencyMiddleware } from "./idempotency.js";
import { detectRequestedHederaNetwork } from "../chains/hedera/x402.js";
import type { IdempotencyStore } from "../storage/idempotency-db.js";
import type { TachiRouteDeps } from "../chains/tachi/middleware.js";
import { type HederaRail, NETWORK_HEADER } from "../wiring/rail.js";
import type { StoredReceipt } from "../storage/receipts-db.js";

export const RECEIPT_ID_HEADER = "X-Vouch-Receipt-Id";
export const PRICE_ATOMIC_HEADER = "X-Vouch-Price-Atomic";

export type AnswerRouteDeps = {
  config: AgentConfig;
  x402Middleware: MiddlewareHandler;
  quorum: QuorumService;
  quoteQuorum: QuorumService;
  signal: SignalService;
  receipts: ReceiptService;
  books: BooksService;
  view: ReturnType<typeof createReceiptView>;
  tachi?: TachiRouteDeps;
  testnet: HederaRail;
  mainnet?: HederaRail;
  idempotency: IdempotencyStore;
};

export function railFor(deps: AnswerRouteDeps, c: Context): HederaRail {
  const wantsMainnet = detectRequestedHederaNetwork(c.req.header("PAYMENT-SIGNATURE")) === "hedera:mainnet";
  return wantsMainnet && deps.mainnet ? deps.mainnet : deps.testnet;
}

export type AlternatePayment = { when: (c: Context) => boolean; middleware: MiddlewareHandler };

export function registerPaidEndpoint(
  app: Hono,
  path: string,
  deps: AnswerRouteDeps,
  validate: MiddlewareHandler,
  alternate?: AlternatePayment,
): void {
  const { x402Middleware } = deps;
  const idempotencyMiddleware = createIdempotencyMiddleware(deps.idempotency);
  const settlementReader = new x402HTTPClient(new x402Client());

  const capturePayment: MiddlewareHandler = async (c, next) => {
    await next();
    const receiptId = c.res.headers.get(RECEIPT_ID_HEADER);
    if (c.res.status !== 200 || !receiptId) return;
    const rail = c.res.headers.get(NETWORK_HEADER) === "hedera:mainnet" && deps.mainnet ? deps.mainnet : deps.testnet;
    const { receipts, books } = rail;
    try {
      const settlement = readSettlement(c.res, settlementReader);
      const priceAtomic = c.res.headers.get(PRICE_ATOMIC_HEADER);
      const buyerAccountId = settlement.payer ?? null;
      receipts.attachPayment(receiptId, {
        paymentTxId: settlement.transaction,
        buyerAccountId,
        priceAtomic,
        asset: rail.usdcTokenId,
      });
      const receipt = receipts.get(receiptId);
      if (priceAtomic && receipt) {
        books.recordSaleRevenue({
          receiptId,
          label: receipt.endpoint === SIGNAL_ENDPOINT ? `signal ${receipt.query}` : receipt.query,
          buyerAccountId,
          priceAtomic,
          asset: rail.usdcTokenId,
          paymentTxId: settlement.transaction,
        });
      }
    } catch {
      return;
    }
  };

  app.use(path, validate);
  app.use(path, idempotencyMiddleware);
  app.use(path, capturePayment);
  app.use(path, (c, next) => (alternate?.when(c) ? alternate.middleware(c, next) : x402Middleware(c, next)));
}

export function anchorAnswer(
  books: BooksService,
  receipt: StoredReceipt,
  costSources: { costGroupId?: string }[],
): void {
  books.linkReceiptCostGroups(receipt.id, costSources);
  if (receipt.hcs) {
    books.recordHcsAnswerFee({ receiptId: receipt.id, txId: receipt.hcs.transactionId, timestamp: receipt.createdAt });
  }
}
