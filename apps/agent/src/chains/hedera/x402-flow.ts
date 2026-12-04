import { serve } from "@hono/node-server";
import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner } from "@x402/hedera";
import type { AddressInfo } from "node:net";
import { createAgentApp } from "../../app.js";
import type { AgentConfig } from "../../config.js";
import { hashScanTxUrl, waitForTransaction } from "./client.js";
import { createHederaX402Middleware } from "./x402.js";

export type Check = (condition: boolean, message: string) => void;

export type X402FlowResult = {
  transactionId: string;
  hashScanUrl: string;
  buyerBalanceBefore: number;
  agentBalanceAfter: number;
  buyerBalanceAfter: number;
};

async function usdcBalance(config: AgentConfig, accountId: string): Promise<number> {
  const response = await fetch(
    `${config.mirrorUrl}/api/v1/accounts/${accountId}/tokens?token.id=${config.usdcTokenId}`,
  );
  const body = (await response.json()) as { tokens?: { balance: number }[] };
  return body.tokens?.[0]?.balance ?? 0;
}

export async function runX402Flow(config: AgentConfig, check: Check): Promise<X402FlowResult> {
  const { agentAccountId, buyerAccountId, buyerPrivateKey } = config;
  if (!agentAccountId || !buyerAccountId || !buyerPrivateKey) {
    throw new Error("Agent/buyer not bootstrapped. Run `pnpm keygen` and `pnpm bootstrap:hedera` first.");
  }

  const priceAtomic = Number(config.priceUsdcAtomic);
  const buyerBalanceBefore = await usdcBalance(config, buyerAccountId);
  check(
    buyerBalanceBefore >= priceAtomic,
    `buyer ${buyerAccountId} holds ${buyerBalanceBefore} atomic USDC (needs ${priceAtomic}); fund at https://faucet.circle.com/`,
  );

  const app = createAgentApp({
    config,
    x402Middleware: createHederaX402Middleware({
      blocky402Url: config.blocky402Url,
      agentAccountId,
      usdcTokenId: config.usdcTokenId,
      priceUsdcAtomic: config.priceUsdcAtomic,
      network: config.network,
    }),
  });
  const server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/price?pair=HBAR-USDC`;

  try {
    const unpaid = await fetch(url);
    check(unpaid.status === 402, "unpaid request returns HTTP 402");
    const paymentRequired = new x402HTTPClient(new x402Client()).getPaymentRequiredResponse((name) =>
      unpaid.headers.get(name),
    );
    const accepted = paymentRequired.accepts[0];
    check(paymentRequired.x402Version === 2, "PAYMENT-REQUIRED is x402 v2");
    check(accepted?.network === "hedera:testnet", "accepts hedera:testnet");
    check(accepted?.asset === config.usdcTokenId, `asset is ${config.usdcTokenId}`);
    check(accepted?.payTo === agentAccountId, "payTo is the agent account");
    check(
      paymentRequired.extensions !== undefined && "bazaar" in paymentRequired.extensions,
      "bazaar extension declared",
    );

    const signer = createClientHederaSigner(buyerAccountId, PrivateKey.fromStringECDSA(buyerPrivateKey), {
      network: config.network,
    });
    const httpClient = new x402HTTPClient(new x402Client().register("hedera:*", new ExactHederaScheme(signer)));
    const paid = await wrapFetchWithPayment(fetch, httpClient)(url);
    check(paid.status === 200, `paid request returns HTTP 200 (got ${paid.status})`);

    const body = (await paid.json()) as { pair: string; stub: boolean };
    check(body.pair === "HBAR-USDC" && body.stub === true, "body is the M1 stub for HBAR-USDC");

    const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
    check(settlement.success, "PAYMENT-RESPONSE reports success");
    check(settlement.payer === buyerAccountId, `payer is ${buyerAccountId}`);

    const mirrorTx = await waitForTransaction(config.mirrorUrl, settlement.transaction);
    check(mirrorTx?.result === "SUCCESS", "transaction reached consensus on Hedera testnet");
    const credited = mirrorTx?.token_transfers?.some(
      (t) => t.token_id === config.usdcTokenId && t.account === agentAccountId && t.amount === priceAtomic,
    );
    check(credited === true, `agent was credited ${priceAtomic} atomic USDC`);

    return {
      transactionId: settlement.transaction,
      hashScanUrl: hashScanTxUrl(settlement.transaction),
      buyerBalanceBefore,
      agentBalanceAfter: await usdcBalance(config, agentAccountId),
      buyerBalanceAfter: await usdcBalance(config, buyerAccountId),
    };
  } finally {
    server.close();
  }
}
