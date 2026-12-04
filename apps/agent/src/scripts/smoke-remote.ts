import { setTimeout } from "node:timers/promises";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import type { BooksResponse } from "../books/types.js";
import { createBuyerClient } from "../chains/hedera/buyer.js";
import { hashScanTxUrl, waitForTopicMessage, waitForTransaction } from "../chains/hedera/client.js";
import { loadConfig } from "../config.js";
import { consoleCheck as check } from "./console-check.js";

const POLL_ATTEMPTS = 8;
const POLL_DELAY_MS = 3000;
const BAZAAR_LIMIT = 50;

type Json = Record<string, any>;

async function getJson<T = Json>(url: string): Promise<T> {
  const response = await fetch(url);
  check(response.ok, `GET ${url} -> ${response.status}`);
  return (await response.json()) as T;
}

async function poll<T>(read: () => Promise<T | undefined>): Promise<T | undefined> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt++) {
    const value = await read();
    if (value !== undefined) return value;
    await setTimeout(POLL_DELAY_MS);
  }
}

async function isIndexedInBazaar(blocky402Url: string, resourceUrl: string): Promise<boolean> {
  const found = await poll(async () => {
    const body = await getJson<{ items: { resource: string }[] }>(
      `${blocky402Url}/discovery/resources?limit=${BAZAAR_LIMIT}`,
    );
    return body.items.some((item) => item.resource.startsWith(resourceUrl)) ? true : undefined;
  });
  return found === true;
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2]?.replace(/\/+$/, "");
  if (!baseUrl?.startsWith("http")) {
    throw new Error("Usage: pnpm smoke:remote https://<app>.fly.dev");
  }
  const config = loadConfig();
  const { agentAccountId, buyerAccountId, hcsAnswersTopicId } = config;
  if (!agentAccountId || !buyerAccountId || !hcsAnswersTopicId) {
    throw new Error("Run `pnpm bootstrap:hedera` first so the account and topic ids are in .env");
  }

  const health = await getJson(`${baseUrl}/health`);
  check(health.status === "ok" && health.agentAccountId === agentAccountId, `health ok for agent ${agentAccountId} (${health.milestone})`);
  const card = await getJson(`${baseUrl}/.well-known/agent.json`);
  check(card.name === "Vouch" && card.url === baseUrl, `agent card advertises ${card.url}`);
  const ucp = await getJson(`${baseUrl}/.well-known/ucp`);
  check(ucp.ucp.version === "2026-08-25", "UCP manifest served");

  const priceUrl = `${baseUrl}/v1/price?pair=HBAR-USDC`;
  const unpaid = await fetch(priceUrl);
  check(unpaid.status === 402, "unpaid request returns HTTP 402");
  const required = new x402HTTPClient(new x402Client()).getPaymentRequiredResponse((name) => unpaid.headers.get(name));
  check(required.extensions !== undefined && "bazaar" in required.extensions, "402 declares the bazaar extension");
  check(required.accepts[0]?.payTo === agentAccountId, `payTo is ${agentAccountId}`);

  const { httpClient, payFetch } = createBuyerClient(config);
  const paid = await payFetch(priceUrl);
  check(paid.status === 200, `paid request returns HTTP 200 (got ${paid.status})`);
  const answer = (await paid.json()) as Json;
  const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
  check(settlement.success && settlement.payer === buyerAccountId, `settled for payer ${buyerAccountId}`);
  const tx = await waitForTransaction(config.mirrorUrl, settlement.transaction);
  check(tx?.result === "SUCCESS", "payment reached consensus on Hedera testnet");

  const onChain = await waitForTopicMessage(config.mirrorUrl, hcsAnswersTopicId, answer.hcs.sequenceNumber);
  check(onChain !== undefined, "HCS answer is readable on the mirror node");
  const verify = await getJson(`${baseUrl}/v1/receipt/${answer.receiptId}/verify`);
  check(verify.valid === true, "receipt verifies (payload hash, signature, HCS message)");

  const books = await poll(async () => {
    const current = await getJson<BooksResponse>(`${baseUrl}/v1/books`);
    return current.entries.some((entry) => entry.txId === settlement.transaction) ? current : undefined;
  });
  check(books !== undefined, "/v1/books lists the sale");
  const margin = books?.marginPerSale.find((row) => row.receiptId === answer.receiptId);
  check((margin?.marginUsd ?? 0) > 0, `the sale cleared its costs (margin ${margin?.marginUsd})`);

  const indexed = await isIndexedInBazaar(config.blocky402Url, `${baseUrl}/v1/price`);

  console.log(`\nPayment: ${hashScanTxUrl(settlement.transaction)}`);
  console.log(`Answer: ${answer.pair} ${answer.price} ${answer.status}, ${answer.sources.length} sources`);
  console.log(`HCS answers #${answer.hcs.sequenceNumber}: ${answer.hcs.hashScanTxUrl}`);
  console.log(`Receipt: ${answer.receiptUrl}`);
  console.log(`Books: ${baseUrl}/v1/books (net outside profit $${books?.summary.netOutsideProfitUsd})`);
  console.log(`Blocky402 Bazaar: ${indexed ? "indexed" : "not indexed yet"} (${config.blocky402Url}/discovery/resources)`);
}

main().catch((error: unknown) => {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
