import { createHash } from "node:crypto";
import type { FailedSource, RawPriceSample, SupportedPair } from "./types.js";
import { parseJson } from "../util/json.js";

const SOURCE_TIMEOUT_MS = 4000;

export type SourceFetcher = (
  pair: SupportedPair,
  fetchImpl?: typeof fetch,
) => Promise<{ samples: RawPriceSample[]; failedSources: FailedSource[] }>;

type SourceDefinition = { name: string; url: string; extract: (body: unknown) => number };

type CoinbaseBody = { data: { amount: string } };
type OkxBody = { data: { last: string }[] };
type KrakenBody = { result: Record<string, { c: [string, ...string[]] }> };

const okx = (instId: string): SourceDefinition => ({
  name: "okx",
  url: `https://www.okx.com/api/v5/market/ticker?instId=${instId}`,
  extract: (body) => Number((body as OkxBody).data[0]?.last),
});

const coinbase = (market: string): SourceDefinition => ({
  name: "coinbase",
  url: `https://api.coinbase.com/v2/prices/${market}/spot`,
  extract: (body) => Number((body as CoinbaseBody).data.amount),
});

const kraken = (krakenPair: string): SourceDefinition => ({
  name: "kraken",
  url: `https://api.kraken.com/0/public/Ticker?pair=${krakenPair}`,
  extract: (body) => Number(Object.values((body as KrakenBody).result)[0]?.c[0]),
});

const SOURCES: Record<SupportedPair, SourceDefinition[]> = {
  "HBAR-USDC": [
    okx("HBAR-USDT"),
    coinbase("HBAR-USD"),
    kraken("HBARUSD"),
    {
      name: "saucerswap",
      url: "https://api.saucerswap.finance/tokens/0.0.1456986",
      extract: (body) => Number((body as { priceUsd: string | number }).priceUsd),
    },
  ],
  "BTC-USD": [
    okx("BTC-USDT"),
    coinbase("BTC-USD"),
    kraken("XBTUSD"),
    {
      name: "coingecko",
      url: "https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd",
      extract: (body) => Number((body as { bitcoin: { usd: number } }).bitcoin.usd),
    },
  ],
};

async function fetchOne(
  definition: SourceDefinition,
  fetchImpl: typeof fetch,
): Promise<RawPriceSample | FailedSource> {
  const fetchedAt = new Date().toISOString();
  try {
    const response = await fetchImpl(definition.url, { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();
    const value = definition.extract(parseJson(text));
    if (!Number.isFinite(value) || value <= 0) throw new Error("no valid price in response");
    const sourceHash = `0x${createHash("sha256").update(text).digest("hex")}`;
    return { source: definition.name, value, fetchedAt, sourceHash };
  } catch (error) {
    return { source: definition.name, error: error instanceof Error ? error.message : String(error), fetchedAt };
  }
}

export type PaidPriceSource = { fetchPrice(pair: SupportedPair): Promise<RawPriceSample | FailedSource> };

export function createPriceSourceFetcher(paidSource?: PaidPriceSource, fetchImpl: typeof fetch = fetch): SourceFetcher {
  return async (pair, callFetch = fetchImpl) => {
    const results = await Promise.all([
      ...SOURCES[pair].map((definition) => fetchOne(definition, callFetch)),
      ...(paidSource ? [paidSource.fetchPrice(pair)] : []),
    ]);
    const samples: RawPriceSample[] = [];
    const failedSources: FailedSource[] = [];
    for (const result of results) {
      if ("error" in result) failedSources.push(result);
      else samples.push(result);
    }
    return { samples, failedSources };
  };
}

export const fetchPriceSources: SourceFetcher = createPriceSourceFetcher();
