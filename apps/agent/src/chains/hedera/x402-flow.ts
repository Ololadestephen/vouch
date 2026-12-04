import { serve } from "@hono/node-server";
import { PrivateKey } from "@hiero-ledger/sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner } from "@x402/hedera";
import type { AddressInfo } from "node:net";
import type { AgentConfig } from "../../config.js";
import { createAgentRuntime } from "../../runtime.js";
import { hashScanTxUrl, waitForTopicMessage, waitForTransaction } from "./client.js";
import { type Check, type LedgerProof, verifyLedgerAndBooks } from "./ledger-proof.js";

export type { Check };

export type PaidAnswer = {
  receiptId: string;
  pair: string;
  price: number;
  status: string;
  priceAtomic: string;
  sources: { source: string; value: number; costGroupId?: string }[];
  hcs: {
    topicId: string;
    sequenceNumber: number;
    transactionId: string;
    hashScanTxUrl: string;
    mirrorMessageUrl: string;
  };
};

type ReceiptLookup = { payment: { paymentTxId: string } | null };

type VerifyResult = {
  valid: boolean;
  checks: { payloadHashMatches: boolean; signatureValid: boolean; hcsMessageMatches: boolean };
};

export type X402FlowResult = {
  transactionId: string;
  hashScanUrl: string;
  buyerBalanceBefore: number;
  agentBalanceAfter: number;
  buyerBalanceAfter: number;
  answer: PaidAnswer;
  ledger: LedgerProof;
};

async function usdcBalance(config: AgentConfig, accountId: string): Promise<number> {
  const response = await fetch(
    `${config.mirrorUrl}/api/v1/accounts/${accountId}/tokens?token.id=${config.usdcTokenId}`,
  );
  const body = (await response.json()) as { tokens?: { balance: number }[] };
  return body.tokens?.[0]?.balance ?? 0;
}

async function getJson<T>(url: string): Promise<T> {
  return (await (await fetch(url)).json()) as T;
}

export async function runX402Flow(config: AgentConfig, check: Check): Promise<X402FlowResult> {
  const { agentAccountId, buyerAccountId, buyerPrivateKey, hcsAnswersTopicId } = config;
  if (!agentAccountId || !buyerAccountId || !buyerPrivateKey || !hcsAnswersTopicId) {
    throw new Error("Agent/buyer not bootstrapped. Run `pnpm keygen` and `pnpm bootstrap:hedera` first.");
  }

  const buyerBalanceBefore = await usdcBalance(config, buyerAccountId);
  check(
    buyerBalanceBefore >= Number(config.priceUsdcAtomic),
    `buyer ${buyerAccountId} holds ${buyerBalanceBefore} atomic USDC (needs ${config.priceUsdcAtomic}); fund at https://faucet.circle.com/`,
  );

  const runtime = createAgentRuntime({ ...config, sqlitePath: ":memory:" });
  const server = serve({ fetch: runtime.app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const url = `${baseUrl}/v1/price?pair=HBAR-USDC`;

  try {
    const unsupported = await fetch(`${baseUrl}/v1/price?pair=ETH-USD`);
    check(unsupported.status === 400, "unsupported pair is rejected with 400 before payment");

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
    check(accepted?.amount === config.priceUsdcAtomic, `quoted price is ${config.priceUsdcAtomic} atomic USDC`);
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

    const answer = (await paid.json()) as PaidAnswer;
    check(answer.pair === "HBAR-USDC", "answer is for HBAR-USDC");
    check(answer.status === "AGREED" || answer.status === "DISPUTED", `quorum status is ${answer.status}`);
    check(answer.price > 0, `median price is ${answer.price}`);
    check(answer.sources.length >= 4, `${answer.sources.length} live sources responded`);
    check(answer.sources.some((source) => source.source === "oracle7"), "oracle7 (paid over x402) is one of the sources");
    check(answer.priceAtomic === config.priceUsdcAtomic, `answer was sold at ${answer.priceAtomic} atomic USDC`);
    check(answer.hcs.topicId === hcsAnswersTopicId, `receipt written to HCS topic ${hcsAnswersTopicId}`);
    check(answer.hcs.sequenceNumber >= 1, `HCS sequence number ${answer.hcs.sequenceNumber}`);

    const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
    check(settlement.success, "PAYMENT-RESPONSE reports success");
    check(settlement.payer === buyerAccountId, `payer is ${buyerAccountId}`);

    const mirrorTx = await waitForTransaction(config.mirrorUrl, settlement.transaction);
    check(mirrorTx?.result === "SUCCESS", "transaction reached consensus on Hedera testnet");
    const credited = mirrorTx?.token_transfers?.some(
      (t) =>
        t.token_id === config.usdcTokenId && t.account === agentAccountId && t.amount === Number(answer.priceAtomic),
    );
    check(credited === true, `agent was credited ${answer.priceAtomic} atomic USDC`);

    const receipt = await getJson<ReceiptLookup>(`${baseUrl}/v1/receipt/${answer.receiptId}`);
    check(receipt.payment?.paymentTxId === settlement.transaction, "receipt carries the settled payment transaction");

    const onChain = await waitForTopicMessage(config.mirrorUrl, hcsAnswersTopicId, answer.hcs.sequenceNumber);
    check(onChain !== undefined, "HCS message is readable on the mirror node");
    const verify = await getJson<VerifyResult>(`${baseUrl}/v1/receipt/${answer.receiptId}/verify`);
    check(verify.checks.payloadHashMatches, "payload hash matches");
    check(verify.checks.signatureValid, "ECDSA signature is valid");
    check(verify.checks.hcsMessageMatches, "HCS message matches the receipt");
    check(verify.valid, "receipt verifies end to end");

    const ledger = await verifyLedgerAndBooks({
      config,
      runtime,
      baseUrl,
      check,
      paymentTxId: settlement.transaction,
    });

    return {
      transactionId: settlement.transaction,
      hashScanUrl: hashScanTxUrl(settlement.transaction),
      buyerBalanceBefore,
      agentBalanceAfter: await usdcBalance(config, agentAccountId),
      buyerBalanceAfter: await usdcBalance(config, buyerAccountId),
      answer,
      ledger,
    };
  } finally {
    server.close();
    runtime.close();
  }
}
