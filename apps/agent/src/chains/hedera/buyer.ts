import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createClientHederaSigner } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import type { PaymentRequirements } from "@x402/core/types";
import type { AgentConfig } from "../../config.js";
import type { HederaNetwork } from "./client.js";

export const onlyNetwork =
  (network: HederaNetwork) =>
  (_version: number, requirements: PaymentRequirements[]): PaymentRequirements[] =>
    requirements.filter((requirement) => requirement.network === network);

export function createBuyerClient(
  config: AgentConfig,
  network: HederaNetwork = "hedera:testnet",
): { httpClient: x402HTTPClient; payFetch: typeof fetch } {
  const mainnet = network === "hedera:mainnet";
  const buyerAccountId = mainnet ? config.mainnetBuyerAccountId : config.buyerAccountId;
  const buyerPrivateKey = mainnet ? config.mainnetBuyerPrivateKey : config.buyerPrivateKey;
  if (!buyerAccountId || !buyerPrivateKey) {
    throw new Error(`Buyer not bootstrapped for ${network}. Run \`pnpm keygen${mainnet ? ":mainnet" : ""}\` and \`pnpm bootstrap:${mainnet ? "mainnet" : "hedera"}\` first.`);
  }
  const signer = createClientHederaSigner(buyerAccountId, PrivateKey.fromStringECDSA(buyerPrivateKey), {
    network,
  });
  const httpClient = new x402HTTPClient(new x402Client().register("hedera:*", new ExactHederaScheme(signer)).registerPolicy(onlyNetwork(network)));
  return { httpClient, payFetch: wrapFetchWithPayment(fetch, httpClient) };
}
