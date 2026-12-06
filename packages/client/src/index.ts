import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createClientHederaSigner } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import type {
  BooksResponse,
  HealthResponse,
  PriceResponse,
  ReceiptResponse,
  ReceiptVerifyResponse,
  SignalAsset,
  SignalResponse,
  SupportedPair,
} from "./types.js";

export type * from "./types.js";

export const DEFAULT_VOUCH_URL = "https://usevouch.fly.dev";

export type VouchClientConfig = {
  baseUrl?: string;
  accountId?: string;
  privateKey?: string;
  network?: "hedera:testnet" | "hedera:mainnet";
  fetch?: typeof globalThis.fetch;
};

const PAYMENT_HINT =
  "Payment required: pass { accountId, privateKey } to createVouchClient to pay for this call with a funded Hedera account (testnet by default, or set network: \"hedera:mainnet\").";

function buildFetch(config: VouchClientConfig): { fetchImpl: typeof globalThis.fetch; paid: boolean } {
  const baseFetch = config.fetch ?? globalThis.fetch;
  if (!config.accountId && !config.privateKey) return { fetchImpl: baseFetch, paid: false };
  if (!config.accountId || !config.privateKey) {
    throw new Error("Both accountId and privateKey are required for paid calls");
  }
  const network = config.network ?? "hedera:testnet";
  const signer = createClientHederaSigner(config.accountId, PrivateKey.fromStringECDSA(config.privateKey), {
    network,
  });
  const client = new x402Client()
    .register("hedera:*", new ExactHederaScheme(signer))
    .registerPolicy((_version, requirements) => requirements.filter((requirement) => requirement.network === network));
  return { fetchImpl: wrapFetchWithPayment(baseFetch, new x402HTTPClient(client)), paid: true };
}

export class VouchClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;
  private readonly paid: boolean;

  constructor(config: VouchClientConfig = {}) {
    this.baseUrl = (config.baseUrl ?? DEFAULT_VOUCH_URL).replace(/\/+$/, "");
    ({ fetchImpl: this.fetchImpl, paid: this.paid } = buildFetch(config));
  }

  priceUrl(pair: string = "HBAR-USDC", toleranceBps?: number): string {
    const tolerance = toleranceBps === undefined ? "" : `&toleranceBps=${toleranceBps}`;
    return `${this.baseUrl}/v1/price?pair=${encodeURIComponent(pair)}${tolerance}`;
  }

  signalUrl(asset: string = "HBAR"): string {
    return `${this.baseUrl}/v1/signal?asset=${encodeURIComponent(asset)}`;
  }

  receiptUrl(id: string): string {
    return `${this.baseUrl}/v1/receipt/${encodeURIComponent(id)}`;
  }

  price(pair: SupportedPair = "HBAR-USDC", options: { toleranceBps?: number } = {}): Promise<PriceResponse> {
    return this.getJson<PriceResponse>(this.priceUrl(pair, options.toleranceBps));
  }

  signal(asset: SignalAsset = "HBAR"): Promise<SignalResponse> {
    return this.getJson<SignalResponse>(this.signalUrl(asset));
  }

  receipt(id: string): Promise<ReceiptResponse> {
    return this.getJson<ReceiptResponse>(this.receiptUrl(id));
  }

  verify(id: string): Promise<ReceiptVerifyResponse> {
    return this.getJson<ReceiptVerifyResponse>(`${this.receiptUrl(id)}/verify`);
  }

  books(network: "testnet" | "mainnet" = "testnet"): Promise<BooksResponse> {
    const query = network === "mainnet" ? "?network=mainnet" : "";
    return this.getJson<BooksResponse>(`${this.baseUrl}/v1/books${query}`);
  }

  health(): Promise<HealthResponse> {
    return this.getJson<HealthResponse>(`${this.baseUrl}/health`);
  }

  identity(): Promise<Record<string, unknown>> {
    return this.getJson(`${this.baseUrl}/v1/identity`);
  }

  agentCard(): Promise<Record<string, unknown>> {
    return this.getJson(`${this.baseUrl}/.well-known/agent.json`);
  }

  ucp(): Promise<Record<string, unknown>> {
    return this.getJson(`${this.baseUrl}/.well-known/ucp`);
  }

  getPrice = this.price.bind(this);
  getSignal = this.signal.bind(this);
  getReceipt = this.receipt.bind(this);
  verifyReceipt = this.verify.bind(this);
  getBooks = this.books.bind(this);
  getHealth = this.health.bind(this);
  getIdentity = this.identity.bind(this);

  private async getJson<T>(url: string): Promise<T> {
    const response = await this.fetchImpl(url);
    if (response.status === 402 && !this.paid) throw new Error(PAYMENT_HINT);
    if (!response.ok) {
      throw new Error(`Vouch request to ${url} failed with HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }
}

export function createVouchClient(config: VouchClientConfig = {}): VouchClient {
  return new VouchClient(config);
}
