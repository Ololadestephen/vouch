export type PriceStatus = "AGREED" | "DISPUTED" | "PENDING";

export type PriceResponse = {
  pair: string;
  status: PriceStatus;
  price: number | null;
  stub?: boolean;
  milestone?: string;
  notice?: string;
  timestamp: string;
};

export type HealthResponse = {
  status: "ok";
  milestone: string;
  network: string;
  agentAccountId: string | null;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  hcsAnswersTopicId: string | null;
  hcsLedgerTopicId: string | null;
};

export type VouchClientConfig = {
  baseUrl: string;
  fetch?: typeof globalThis.fetch;
};

export class VouchClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(config: VouchClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = config.fetch ?? globalThis.fetch;
  }

  priceUrl(pair: string): string {
    return `${this.baseUrl}/v1/price?pair=${encodeURIComponent(pair)}`;
  }

  getHealth(): Promise<HealthResponse> {
    return this.getJson<HealthResponse>(`${this.baseUrl}/health`);
  }

  getPrice(pair: string): Promise<PriceResponse> {
    return this.getJson<PriceResponse>(this.priceUrl(pair));
  }

  private async getJson<T>(url: string): Promise<T> {
    const response = await this.fetchImpl(url);
    if (!response.ok) {
      throw new Error(`Vouch request to ${url} failed with HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  }
}
