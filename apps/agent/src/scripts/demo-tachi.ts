import { serve } from "@hono/node-server";
import { TachiClient } from "@tachibtc/tachi-sdk-ts";
import type { AddressInfo } from "node:net";
import { type Hex, encodeFunctionData, keccak256, toHex } from "viem";
import { BILLING_ABI, TOKEN_ABI } from "../chains/tachi/abi.js";
import {
  createTachiWallet,
  describeRevert,
  sendTachiCall,
  simulateTachiCall,
  tachiTxUrl,
} from "../chains/tachi/client.js";
import { loadConfig } from "../config.js";
import { createAgentRuntime } from "../runtime.js";
import { consoleCheck as check } from "./console-check.js";

const DAILY_CAP_ATOMIC = 10_000n;
const APPROVAL_ATOMIC = 1_000_000n;

type Json = Record<string, any>;

const config = loadConfig();
const { tachiBuyerPrivateKey, tachiBillingAddress, tachiTokenAddress } = config;
if (!tachiBuyerPrivateKey || !tachiBillingAddress || !tachiTokenAddress) {
  throw new Error("Run `pnpm tachi:keygen` and `pnpm tachi:deploy` first");
}
const billing = tachiBillingAddress as Hex;
const client = new TachiClient({ baseUrl: config.tachiRpcUrl });
const buyer = createTachiWallet(tachiBuyerPrivateKey);

const remoteUrl = process.argv[2]?.replace(/\/+$/, "");
const runtime = remoteUrl ? undefined : createAgentRuntime({ ...config, sqlitePath: ":memory:" });
const server = runtime ? serve({ fetch: runtime.app.fetch, port: 0, hostname: "127.0.0.1" }) : undefined;
if (server) await new Promise<void>((resolve) => server.once("listening", resolve));
const baseUrl = remoteUrl ?? `http://127.0.0.1:${(server?.address() as AddressInfo).port}`;

async function buy(path: string): Promise<Json> {
  const challenge = await fetch(`${baseUrl}${path}`);
  check(challenge.status === 402, `${path} returns a Tachi 402 challenge`);
  const terms = (await challenge.json()) as Json;
  const receiptHash = keccak256(toHex(`${path}:${terms.challengeId}`));
  const paid = await sendTachiCall(
    client,
    buyer,
    billing,
    encodeFunctionData({
      abi: BILLING_ABI,
      functionName: "payForCall",
      args: [terms.challengeId as Hex, BigInt(terms.amountAtomic), receiptHash],
    }),
  );
  console.log(`payForCall on Signet: ${tachiTxUrl(paid.txHash)}`);
  const answer = await fetch(`${baseUrl}${path}`, {
    headers: { "X-Tachi-Payment-Tx": paid.txHash, "X-Tachi-Challenge-Id": terms.challengeId },
  });
  check(answer.status === 200, `${path} returns the answer after payment (got ${answer.status})`);
  return (await answer.json()) as Json;
}

try {
  await sendTachiCall(client, buyer, billing, encodeFunctionData({ abi: BILLING_ABI, functionName: "setDailyCap", args: [DAILY_CAP_ATOMIC] }));
  await sendTachiCall(
    client,
    buyer,
    tachiTokenAddress,
    encodeFunctionData({ abi: TOKEN_ABI, functionName: "approve", args: [billing, APPROVAL_ATOMIC] }),
  );
  check(true, `daily cap set to ${DAILY_CAP_ATOMIC} atomic tUSDC and billing approved`);

  const risk = await buy("/v1/risk?asset=BTC");
  console.log(`BTC risk: ${risk.riskLevel} (${risk.status}), price ${risk.price}`);
  console.log(`Explorer: ${risk.tachiPayment.explorerTxUrl}`);

  const price = await buy("/v1/price?pair=BTC-USD&chain=tachi");
  console.log(`BTC-USD quorum price: ${price.price} (${price.status})`);
  console.log(`Explorer: ${price.tachiPayment.explorerTxUrl}`);

  const overCap = await simulateTachiCall(
    client,
    buyer.evmAddress,
    billing,
    encodeFunctionData({
      abi: BILLING_ABI,
      functionName: "payForCall",
      args: [keccak256(toHex("over-cap")), 5_000n, keccak256(toHex("over-cap-receipt"))],
    }),
  );
  const reason = describeRevert(overCap.return_data);
  check(overCap.status === 0 && reason.startsWith("DailyCapExceeded"), `a third call is rejected on Signet: ${reason}`);
  runtime?.tachiStore.recordEvent({
    timestamp: new Date().toISOString(),
    kind: "cap_rejected",
    endpoint: "/v1/risk",
    query: "BTC",
    challengeId: null,
    buyerAddress: buyer.evmAddress,
    amountAtomic: "5000",
    receiptHash: null,
    txHash: null,
    reason,
  });
} finally {
  server?.close();
  runtime?.close();
}
