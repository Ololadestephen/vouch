import { x402Client, x402HTTPClient } from "@x402/core/client";
import { createBuyerClient } from "../chains/hedera/buyer.js";
import { hashScanAccountUrl, hashScanTopicUrl, hashScanTxUrl, waitForTransaction } from "../chains/hedera/client.js";
import { loadConfig } from "../config.js";
import { consoleCheck as check } from "./console-check.js";

type Json = Record<string, any>;

const NETWORK = "hedera:mainnet";
const MAINNET_FEE_PAYER = "0.0.10571514";

async function getJson(url: string): Promise<Json> {
  return (await (await fetch(url)).json()) as Json;
}

const config = loadConfig();
const baseUrl = (process.argv[2] ?? "https://usevouch.fly.dev").replace(/\/+$/, "");
const { mainnetAgentAccountId, mainnetBuyerAccountId, mainnetUsdcTokenId } = config;
if (!mainnetAgentAccountId || !mainnetBuyerAccountId) throw new Error("Run `pnpm bootstrap:mainnet` first");

const unpaid = await fetch(`${baseUrl}/v1/price?pair=HBAR-USDC`);
check(unpaid.status === 402, "unpaid request returns HTTP 402");
const required = new x402HTTPClient(new x402Client()).getPaymentRequiredResponse((name) => unpaid.headers.get(name));
const mainnetAccept = required.accepts.find((accept) => accept.network === NETWORK);
check(required.accepts.some((accept) => accept.network === "hedera:testnet"), "the 402 still offers hedera:testnet");
check(mainnetAccept !== undefined, "the 402 also offers hedera:mainnet");
check(mainnetAccept?.payTo === mainnetAgentAccountId, `mainnet payTo is ${mainnetAgentAccountId}`);
check(mainnetAccept?.asset === mainnetUsdcTokenId, `mainnet asset is ${mainnetUsdcTokenId}`);
check((mainnetAccept?.extra as Json | undefined)?.feePayer === MAINNET_FEE_PAYER, `mainnet feePayer is ${MAINNET_FEE_PAYER}`);

const testnetBefore = await getJson(`${baseUrl}/v1/books`);
const { httpClient, payFetch } = createBuyerClient(config, NETWORK);

async function buy(path: string): Promise<{ answer: Json; txId: string }> {
  const response = await payFetch(`${baseUrl}${path}`);
  check(response.status === 200, `paid ${path} returns HTTP 200 (got ${response.status})`);
  const answer = (await response.json()) as Json;
  check(response.headers.get("X-Vouch-Network") === NETWORK, "answer came from the mainnet rail");
  const settlement = httpClient.getPaymentSettleResponse((name) => response.headers.get(name));
  const tx = await waitForTransaction(config.mainnetMirrorUrl, settlement.transaction);
  check(tx?.result === "SUCCESS", "payment reached consensus on Hedera mainnet");
  const verify = await getJson(`${baseUrl}/v1/receipt/${answer.receiptId}/verify`);
  check(verify.valid === true, "receipt verifies against the mainnet HCS message");
  console.log(`Payment: ${hashScanTxUrl(settlement.transaction, NETWORK)}`);
  console.log(`HCS answers #${answer.hcs.sequenceNumber}: ${answer.hcs.hashScanTxUrl}`);
  console.log(`Receipt: ${answer.receiptUrl}`);
  return { answer, txId: settlement.transaction };
}

const price = await buy("/v1/price?pair=HBAR-USDC");
check(price.answer.chain === NETWORK, "price receipt is on hedera:mainnet");
check(price.answer.sources.length === 4, "price used the 4 free sources");
check(!price.answer.sources.some((source: Json) => source.source === "oracle7"), "oracle7 was not used on mainnet");
check(price.answer.sourcePolicy === "mainnet_free_sources_only" && Boolean(price.answer.notice), "price carries the explicit source notice");

const signal = await buy("/v1/signal?asset=HBAR");
check(signal.answer.chain === NETWORK, "signal receipt is on hedera:mainnet");
check(signal.answer.votes.length === 3, "signal has 3 classifier votes");

const books = await getJson(`${baseUrl}/v1/books?network=mainnet`);
const categories = books.entries.map((entry: Json) => entry.category);
check(categories.filter((category: string) => category === "x402_sale").length >= 2, "mainnet books list both sales");
check(categories.includes("jev_classify") && categories.includes("nearai_classify"), "mainnet books log the real classifier costs");
check(categories.includes("hcs_answer_fee"), "mainnet books log the HCS fees");
check(books.marginPerSale.every((row: Json) => row.marginUsd > 0), "every mainnet sale has a positive margin");
const testnetAfter = await getJson(`${baseUrl}/v1/books`);
check(testnetAfter.entries.length === testnetBefore.entries.length, "testnet books were not modified by the mainnet calls");

console.log(`Mainnet agent: ${hashScanAccountUrl(mainnetAgentAccountId, NETWORK)}`);
console.log(`Answers topic: ${hashScanTopicUrl(config.mainnetHcsAnswersTopicId ?? "", NETWORK)}`);
console.log(`Ledger topic:  ${hashScanTopicUrl(config.mainnetHcsLedgerTopicId ?? "", NETWORK)}`);
