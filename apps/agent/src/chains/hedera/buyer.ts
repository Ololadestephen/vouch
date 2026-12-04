import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createClientHederaSigner } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import type { AgentConfig } from "../../config.js";

export function createBuyerClient(config: AgentConfig): { httpClient: x402HTTPClient; payFetch: typeof fetch } {
  const { buyerAccountId, buyerPrivateKey } = config;
  if (!buyerAccountId || !buyerPrivateKey) {
    throw new Error("Buyer not bootstrapped. Run `pnpm keygen` and `pnpm bootstrap:hedera` first.");
  }
  const signer = createClientHederaSigner(buyerAccountId, PrivateKey.fromStringECDSA(buyerPrivateKey), {
    network: config.network,
  });
  const httpClient = new x402HTTPClient(new x402Client().register("hedera:*", new ExactHederaScheme(signer)));
  return { httpClient, payFetch: wrapFetchWithPayment(fetch, httpClient) };
}
