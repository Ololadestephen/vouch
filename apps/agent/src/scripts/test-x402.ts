import { serve } from "@hono/node-server";
import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner } from "@x402/hedera";
import type { AddressInfo } from "node:net";
import { createAgentApp } from "../app.js";
import { hashScanTxUrl, waitForTransaction } from "../chains/hedera/client.js";
import { createHederaX402Middleware } from "../chains/hedera/x402.js";
import { loadConfig } from "../config.js";

function fail(message: string): never {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

function expect(condition: boolean, message: string): void {
  if (!condition) fail(message);
  console.log(`ok: ${message}`);
}

async function usdcBalance(mirrorUrl: string, accountId: string, tokenId: string): Promise<number> {
  const response = await fetch(`${mirrorUrl}/api/v1/accounts/${accountId}/tokens?token.id=${tokenId}`);
  const body = (await response.json()) as { tokens?: { balance: number }[] };
  return body.tokens?.[0]?.balance ?? 0;
}

const config = loadConfig();
const { agentAccountId, buyerAccountId, buyerPrivateKey } = config;
if (!agentAccountId || !buyerAccountId || !buyerPrivateKey) {
  fail("Agent/buyer not bootstrapped. Run `pnpm keygen` and `pnpm bootstrap:hedera` first.");
}

const priceAtomic = Number(config.priceUsdcAtomic);
const buyerBalance = await usdcBalance(config.mirrorUrl, buyerAccountId, config.usdcTokenId);
expect(buyerBalance >= priceAtomic, `buyer ${buyerAccountId} holds ${buyerBalance} atomic USDC (needs ${priceAtomic}); fund at https://faucet.circle.com/`);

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
const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const url = `${baseUrl}/v1/price?pair=HBAR-USDC`;

try {
  const unpaid = await fetch(url);
  expect(unpaid.status === 402, "unpaid request returns HTTP 402");
  const paymentRequired = new x402HTTPClient(new x402Client()).getPaymentRequiredResponse(
    (name) => unpaid.headers.get(name),
  );
  const accepted = paymentRequired.accepts[0];
  expect(paymentRequired.x402Version === 2, "PAYMENT-REQUIRED is x402 v2");
  expect(accepted?.network === "hedera:testnet", "accepts hedera:testnet");
  expect(accepted?.asset === config.usdcTokenId, `asset is ${config.usdcTokenId}`);
  expect(accepted?.payTo === agentAccountId, "payTo is the agent account");
  expect(paymentRequired.extensions !== undefined && "bazaar" in paymentRequired.extensions, "bazaar extension declared");

  const signer = createClientHederaSigner(buyerAccountId, PrivateKey.fromStringECDSA(buyerPrivateKey), {
    network: config.network,
  });
  const client = new x402Client().register("hedera:*", new ExactHederaScheme(signer));
  const httpClient = new x402HTTPClient(client);
  const paid = await wrapFetchWithPayment(fetch, httpClient)(url);
  expect(paid.status === 200, `paid request returns HTTP 200 (got ${paid.status})`);

  const body = (await paid.json()) as { pair: string; stub: boolean };
  expect(body.pair === "HBAR-USDC" && body.stub === true, "body is the M1 stub for HBAR-USDC");

  const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
  expect(settlement.success, "PAYMENT-RESPONSE reports success");
  expect(settlement.payer === buyerAccountId, `payer is ${buyerAccountId}`);

  const mirrorTx = await waitForTransaction(config.mirrorUrl, settlement.transaction);
  expect(mirrorTx?.result === "SUCCESS", "transaction reached consensus on Hedera testnet");
  const credited = mirrorTx?.token_transfers?.some(
    (t) => t.token_id === config.usdcTokenId && t.account === agentAccountId && t.amount === priceAtomic,
  );
  expect(credited === true, `agent was credited ${priceAtomic} atomic USDC`);
  console.log(`\nSettled: ${hashScanTxUrl(settlement.transaction)}`);
} finally {
  server.close();
}
