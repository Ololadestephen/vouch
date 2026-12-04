import { randomBytes } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import type { AgentConfig } from "../../config.js";
import type { AnswerSigner } from "../../signing/signer.js";
import type { TachiStore } from "../../storage/tachi-db.js";
import { TACHI_SIGNET_CHAIN_ID, type VerifiedPayment } from "./client.js";

export const TACHI_NETWORK = "tachi:signet";
export const PAYMENT_REQUIRED_HEADER = "X-Tachi-Payment-Required";
export const PAYMENT_TX_HEADER = "X-Tachi-Payment-Tx";
export const CHALLENGE_ID_HEADER = "X-Tachi-Challenge-Id";

export type TachiConfigView = Pick<
  AgentConfig,
  "tachiRpcUrl" | "tachiBillingAddress" | "tachiTokenAddress" | "tachiAgentEvmAddress"
>;

export type PaymentVerifier = (input: {
  txHash: string;
  billingAddress: string;
  expectedChallengeId: string;
  minAmountAtomic: bigint;
}) => Promise<VerifiedPayment>;

export type TachiRouteDeps = {
  config: TachiConfigView;
  store: TachiStore;
  signer: AnswerSigner;
  verifyPayment: PaymentVerifier;
  readRemainingCap?: (buyer: string) => Promise<bigint | null>;
  newChallengeId?: () => string;
};

export type TachiPayment = { txHash: string; challengeId: string; buyer: string; amountAtomic: string; receiptHash: string };

const verified = new WeakMap<Request, TachiPayment>();

export const tachiPaymentFor = (c: Context): TachiPayment | undefined => verified.get(c.req.raw);

export const isTachiConfigured = (config: TachiConfigView): boolean =>
  Boolean(config.tachiBillingAddress && config.tachiTokenAddress);

const randomChallengeId = (): string => `0x${randomBytes(32).toString("hex")}`;

export function createTachiPaymentMiddleware(
  deps: TachiRouteDeps,
  getPriceAtomic: (c: Context) => Promise<string> | string,
): MiddlewareHandler {
  const { config, store } = deps;

  async function challenge(c: Context, amountAtomic: string, error?: string) {
    const challengeId = (deps.newChallengeId ?? randomChallengeId)();
    const body = {
      x402Version: 2,
      scheme: "tachi-billing",
      network: TACHI_NETWORK,
      chainId: TACHI_SIGNET_CHAIN_ID,
      rpcUrl: config.tachiRpcUrl,
      billingContract: config.tachiBillingAddress,
      tokenContract: config.tachiTokenAddress,
      payee: config.tachiAgentEvmAddress,
      challengeId,
      amountAtomic,
      pricingRule: "adaptive usage-based price from Vouch",
      ...(error ? { error } : {}),
    };
    c.header(PAYMENT_REQUIRED_HEADER, Buffer.from(JSON.stringify(body)).toString("base64"));
    return c.json(body, 402);
  }

  return async (c, next) => {
    const billingAddress = config.tachiBillingAddress;
    if (!billingAddress || !config.tachiTokenAddress) {
      return c.json({ error: "Tachi Signet billing contract not deployed yet" }, 503);
    }
    const amountAtomic = await getPriceAtomic(c);
    const txHash = c.req.header(PAYMENT_TX_HEADER);
    const challengeId = c.req.header(CHALLENGE_ID_HEADER);
    if (!txHash || !challengeId) return challenge(c, amountAtomic);

    if (store.hasTxOrChallenge(txHash, challengeId)) {
      return challenge(c, amountAtomic, "this payment was already used");
    }
    let payment: VerifiedPayment;
    try {
      payment = await deps.verifyPayment({
        txHash,
        billingAddress,
        expectedChallengeId: challengeId,
        minAmountAtomic: BigInt(amountAtomic),
      });
    } catch (error) {
      return challenge(c, amountAtomic, error instanceof Error ? error.message : "payment could not be verified");
    }

    const url = new URL(c.req.url);
    store.recordEvent({
      timestamp: new Date().toISOString(),
      kind: "charge",
      endpoint: url.pathname,
      query: url.searchParams.get("pair") ?? url.searchParams.get("asset") ?? "",
      challengeId,
      buyerAddress: payment.buyer,
      amountAtomic: payment.amount.toString(),
      receiptHash: payment.receiptHash,
      txHash,
      reason: null,
    });
    const info: TachiPayment = {
      txHash,
      challengeId,
      buyer: payment.buyer,
      amountAtomic: payment.amount.toString(),
      receiptHash: payment.receiptHash,
    };
    verified.set(c.req.raw, info);
    c.header("X-Tachi-Verified-Buyer", info.buyer);
    c.header("X-Tachi-Verified-Amount", info.amountAtomic);
    c.header("X-Tachi-Verified-Receipt-Hash", info.receiptHash);
    await next();
  };
}
