import { randomUUID, createHash } from "node:crypto";
import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createClientHederaSigner } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { z } from "zod";
import type { PaidPriceSource } from "../../quorum/sources.js";
import type { FailedSource, RawPriceSample, SupportedPair } from "../../quorum/types.js";
import { readSettlement } from "./x402.js";
import { tryParseJson } from "../../util/json.js";

const ORACLE_PAIRS: Record<SupportedPair, string> = { "HBAR-USDC": "HBAR-USD", "BTC-USD": "BTC-USD" };
const DEFAULT_TTL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_TINYBARS_PER_CALL = "2000000";
const HBAR_ASSET = "0.0.0";
const FALLBACK_TERMS: Oracle7Terms = { amountTinybars: "1000000", payTo: "0.0.11716440" };

const quoteSchema = z.object({ price: z.number().positive() });

export type Oracle7Terms = { amountTinybars: string; payTo: string };

export type Oracle7CostEvent = {
  costGroupId: string;
  pair: SupportedPair;
  oraclePair: string;
  amountTinybars: string;
  payTo: string;
  txId: string | null;
  observedPrice: number;
  fetchedAt: string;
};

export type Oracle7SourceOptions = {
  oracle7Url: string;
  paidFetch: typeof fetch;
  readTerms?: (url: string) => Oracle7Terms | undefined;
  readSettlement?: (response: Response) => { transaction: string; payer?: string } | undefined;
  isPaused?: () => boolean;
  onCostPaid?: (cost: Oracle7CostEvent) => void;
  ttlMs?: number;
  now?: () => number;
};

type CacheEntry = { expiresAt: number; result: Promise<RawPriceSample | FailedSource> };

const settlementClient = new x402HTTPClient(new x402Client());

function defaultReadSettlement(response: Response) {
  return response.headers.has("PAYMENT-RESPONSE") ? readSettlement(response, settlementClient) : undefined;
}

export function createOracle7Source(options: Oracle7SourceOptions): PaidPriceSource {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const now = options.now ?? Date.now;
  const settlementOf = options.readSettlement ?? defaultReadSettlement;
  const cache = new Map<SupportedPair, CacheEntry>();

  async function pay(pair: SupportedPair): Promise<RawPriceSample | FailedSource> {
    const fetchedAt = new Date().toISOString();
    const oraclePair = ORACLE_PAIRS[pair];
    const url = `${options.oracle7Url}/quote/${oraclePair}`;
    const response = await options.paidFetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const settlement = settlementOf(response);
    const terms = options.readTerms?.(url) ?? FALLBACK_TERMS;
    const text = await response.text();
    const costGroupId = `oracle7:${settlement?.transaction ?? randomUUID()}`;
    const emitCost = (observedPrice: number) =>
      settlement &&
      options.onCostPaid?.({
        costGroupId,
        pair,
        oraclePair,
        ...terms,
        txId: settlement.transaction,
        observedPrice,
        fetchedAt,
      });

    const quote = quoteSchema.safeParse(tryParseJson(text));
    if (!quote.success) {
      emitCost(0);
      throw new Error("oracle7 response had no valid price");
    }
    emitCost(quote.data.price);
    return {
      source: "oracle7",
      value: quote.data.price,
      fetchedAt,
      sourceHash: `0x${createHash("sha256").update(text).digest("hex")}`,
      costGroupId,
    };
  }

  return {
    fetchPrice(pair) {
      const cached = cache.get(pair);
      if (cached && cached.expiresAt > now()) return cached.result;
      if (options.isPaused?.()) {
        return Promise.resolve({
          source: "oracle7",
          error: "paused: runway below 7 days",
          fetchedAt: new Date().toISOString(),
        });
      }

      const entry: CacheEntry = {
        expiresAt: Number.POSITIVE_INFINITY,
        result: pay(pair).catch((error: unknown) => ({
          source: "oracle7",
          error: error instanceof Error ? error.message : String(error),
          fetchedAt: new Date().toISOString(),
        })),
      };
      cache.set(pair, entry);
      void entry.result.then((result) => {
        if ("error" in result) cache.delete(pair);
        else entry.expiresAt = now() + ttlMs;
      });
      return entry.result;
    },
  };
}

export function createOracle7PaidFetch(input: {
  agentAccountId: string;
  agentPrivateKey: string;
  network: "hedera:testnet";
}): { paidFetch: typeof fetch; readTerms: (url: string) => Oracle7Terms | undefined } {
  const signer = createClientHederaSigner(input.agentAccountId, PrivateKey.fromStringECDSA(input.agentPrivateKey), {
    network: input.network,
  });
  const client = new x402Client()
    .register("hedera:*", new ExactHederaScheme(signer))
    .setSpendControls({
      allowedAssets: [{ network: input.network, asset: HBAR_ASSET, maxAmountPerPayment: MAX_TINYBARS_PER_CALL }],
    });
  const httpClient = new x402HTTPClient(client);
  const terms = new Map<string, Oracle7Terms>();

  const recordingFetch: typeof fetch = async (request, init) => {
    const response = await fetch(request, init);
    if (response.status === 402) {
      try {
        const accepted = httpClient.getPaymentRequiredResponse((name) => response.headers.get(name)).accepts[0];
        const url = request instanceof Request ? request.url : String(request);
        if (accepted) terms.set(url, { amountTinybars: accepted.amount, payTo: accepted.payTo });
      } catch {
        return response;
      }
    }
    return response;
  };

  return { paidFetch: wrapFetchWithPayment(recordingFetch, httpClient), readTerms: (url) => terms.get(url) };
}
