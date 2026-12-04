import type { Hono } from "hono";
import {
  TACHI_NETWORK,
  type TachiPayment,
  type TachiRouteDeps,
  createTachiPaymentMiddleware,
  isTachiConfigured,
  tachiPaymentFor,
} from "../chains/tachi/middleware.js";
import { TACHI_EXPLORER_BASE, TACHI_SIGNET_CHAIN_ID, tachiAddressUrl, tachiTxUrl } from "../chains/tachi/client.js";
import { quoteAtomicFor } from "../pricing/resolver.js";
import { InsufficientSourcesError } from "../quorum/engine.js";
import { type RiskEvaluation, evaluateBtcRisk } from "../risk/engine.js";
import type { AnswerRouteDeps } from "./shared.js";
import { hashPayload } from "../signing/signer.js";

export const RISK_ENDPOINT = "/v1/risk";
const BTC_PAIR = "BTC-USD";
const DEFAULT_TOLERANCE_BPS = 50;

export const tachiPaymentView = (payment: TachiPayment) => ({
  txHash: payment.txHash,
  buyer: payment.buyer,
  amountAtomic: payment.amountAtomic,
  receiptHash: payment.receiptHash,
  explorerTxUrl: tachiTxUrl(payment.txHash),
});

export async function signTachiAnswer(deps: TachiRouteDeps, payload: Record<string, unknown>, payment: TachiPayment) {
  const signed = { ...payload, chain: TACHI_NETWORK, challengeId: payment.challengeId, paymentTxHash: payment.txHash };
  const payloadHash = hashPayload(signed);
  return {
    payload: signed,
    payloadHash,
    signature: await deps.signer.signHash(payloadHash),
    signerAddress: deps.signer.address,
  };
}

export function tachiPriceFor(deps: AnswerRouteDeps, tachi: TachiRouteDeps) {
  return (toleranceBps: number) =>
    quoteAtomicFor({
      quoteQuorum: deps.quoteQuorum,
      query: { pair: BTC_PAIR, toleranceBps },
      basePriceAtomic: deps.books.getCurrentBasePriceAtomic(),
    }).then((price) => (isTachiConfigured(tachi.config) ? price : deps.books.getCurrentBasePriceAtomic()));
}

export function registerTachiRoutes(app: Hono, deps: AnswerRouteDeps): void {
  const { tachi } = deps;
  if (!tachi) return;
  const priceFor = tachiPriceFor(deps, tachi);

  app.use(RISK_ENDPOINT, async (c, next) => {
    const asset = new URL(c.req.url).searchParams.get("asset") ?? "BTC";
    if (asset !== "BTC") return c.json({ error: "invalid query: asset must be BTC" }, 400);
    await next();
  });
  app.use(
    RISK_ENDPOINT,
    createTachiPaymentMiddleware(tachi, () => priceFor(DEFAULT_TOLERANCE_BPS)),
  );

  app.get(RISK_ENDPOINT, async (c) => {
    const payment = tachiPaymentFor(c);
    if (!payment) return c.json({ error: "payment required" }, 402);
    let risk: RiskEvaluation;
    try {
      const priceEval = await deps.quorum.getEvaluation(BTC_PAIR, DEFAULT_TOLERANCE_BPS);
      const signalEval = await deps.signal.getEvaluation("BTC").catch(() => null);
      risk = evaluateBtcRisk(priceEval, signalEval);
    } catch (error) {
      if (error instanceof InsufficientSourcesError) {
        return c.json({ error: "no price sources available right now, you were not charged" }, 503);
      }
      throw error;
    }
    const signed = await signTachiAnswer(tachi, { endpoint: RISK_ENDPOINT, ...risk }, payment);
    return c.json({
      receiptId: payment.challengeId,
      endpoint: RISK_ENDPOINT,
      chain: TACHI_NETWORK,
      ...risk,
      payloadHash: signed.payloadHash,
      signature: signed.signature,
      signerAddress: signed.signerAddress,
      tachiPayment: tachiPaymentView(payment),
    });
  });

  app.get("/v1/tachi/books", async (c) => {
    const entries = tachi.store.list(200).map((event) => ({
      ...event,
      explorerTxUrl: event.txHash ? tachiTxUrl(event.txHash) : null,
      buyerUrl: tachiAddressUrl(event.buyerAddress),
    }));
    const buyers = [...new Set(entries.filter((entry) => entry.kind === "charge").map((entry) => entry.buyerAddress))].slice(0, 5);
    const remaining = tachi.readRemainingCap
      ? await Promise.all(
          buyers.map(async (address) => ({
            address,
            remainingDailyCapAtomic: await tachi.readRemainingCap?.(address).then((value) => value?.toString() ?? null).catch(() => null),
          })),
        )
      : [];
    return c.json({
      configured: isTachiConfigured(tachi.config),
      network: TACHI_NETWORK,
      chainId: TACHI_SIGNET_CHAIN_ID,
      rpcUrl: tachi.config.tachiRpcUrl,
      explorerBase: TACHI_EXPLORER_BASE,
      tokenAddress: tachi.config.tachiTokenAddress ?? null,
      billingAddress: tachi.config.tachiBillingAddress ?? null,
      payeeAddress: tachi.config.tachiAgentEvmAddress ?? null,
      summary: tachi.store.summary(),
      buyers: remaining,
      entries,
    });
  });
}
