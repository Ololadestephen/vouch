import { serve } from "@hono/node-server";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import type { AddressInfo } from "node:net";
import type { BooksResponse } from "../books/types.js";
import { createBuyerClient } from "../chains/hedera/buyer.js";
import { hashScanTxUrl, waitForTopicMessage, waitForTransaction } from "../chains/hedera/client.js";
import { loadConfig } from "../config.js";
import { createAgentRuntime } from "../runtime.js";
import { consoleCheck as check } from "./console-check.js";

type Json = Record<string, any>;

async function getJson<T = Json>(url: string): Promise<T> {
  return (await (await fetch(url)).json()) as T;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const { hcsAnswersTopicId } = config;
  check(Boolean(config.typesafeApiKey), "TYPESAFE_API_KEY is set in .env");
  check(Boolean(config.nearaiApiKey), "NEARAI_API_KEY is set in .env");
  if (!hcsAnswersTopicId) throw new Error("Run `pnpm bootstrap:hedera` first");

  const remoteUrl = process.argv[2]?.replace(/\/+$/, "");
  const runtime = remoteUrl ? undefined : createAgentRuntime({ ...config, sqlitePath: ":memory:" });
  const server = runtime ? serve({ fetch: runtime.app.fetch, port: 0, hostname: "127.0.0.1" }) : undefined;
  if (server) await new Promise<void>((resolve) => server.once("listening", resolve));
  const baseUrl = remoteUrl ?? `http://127.0.0.1:${(server?.address() as AddressInfo).port}`;

  try {
    const url = `${baseUrl}/v1/signal?asset=HBAR`;
    check((await fetch(`${baseUrl}/v1/signal?asset=ETH`)).status === 400, "unsupported asset is rejected before payment");
    const unpaid = await fetch(url);
    check(unpaid.status === 402, "unpaid request returns HTTP 402");
    const required = new x402HTTPClient(new x402Client()).getPaymentRequiredResponse((name) => unpaid.headers.get(name));
    const { currentBasePriceAtomic } = await getJson(`${baseUrl}/health`);
    check(required.accepts[0]?.amount === currentBasePriceAtomic, `quoted the current base price ${currentBasePriceAtomic} atomic USDC`);
    check(required.extensions !== undefined && "bazaar" in required.extensions, "402 declares the bazaar extension");

    const { httpClient, payFetch } = createBuyerClient(config);
    const paid = await payFetch(url);
    check(paid.status === 200, `paid request returns HTTP 200 (got ${paid.status})`);
    const answer = (await paid.json()) as Json;
    check(answer.votes.length === 3, "three classifiers voted (Jev + two NEAR AI models)");
    check(answer.votes.some((vote: Json) => vote.provider === "typesafe"), "TypeSafe Jev voted");
    const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
    check((await waitForTransaction(config.mirrorUrl, settlement.transaction))?.result === "SUCCESS", "payment reached consensus");
    check((await waitForTopicMessage(config.mirrorUrl, hcsAnswersTopicId, answer.hcs.sequenceNumber)) !== undefined, "HCS answer is readable");
    const verify = await getJson(`${baseUrl}/v1/receipt/${answer.receiptId}/verify`);
    check(verify.valid === true, "signal receipt verifies (payload hash, signature, HCS message)");

    if (runtime) {
      const flush = await runtime.books.flushLedger();
      check(flush !== null && flush.hcs.topicId === config.hcsLedgerTopicId, "ledger batch flushed to the HCS ledger topic");
    }
    const books = await getJson<BooksResponse>(`${baseUrl}/v1/books`);
    const categories = books.entries.map((entry) => entry.category);
    check(categories.includes("jev_classify"), "books log the real Jev cost");
    check(categories.includes("nearai_classify"), "books log the real NEAR AI cost");
    const margin = books.marginPerSale.find((row) => row.receiptId === answer.receiptId);
    check((margin?.marginUsd ?? 0) > 0, `the sale cleared its costs (margin ${margin?.marginUsd})`);

    console.log(`\nSignal: ${answer.asset} ${answer.stance} ${answer.status} confidence ${answer.confidence} (${answer.confidenceSource})`);
    console.log(`Votes: ${answer.votes.map((vote: Json) => `${vote.classifier}=${vote.stance}`).join(", ")}`);
    console.log(`Payment: ${hashScanTxUrl(settlement.transaction)}`);
    console.log(`HCS answers #${answer.hcs.sequenceNumber}: ${answer.hcs.hashScanTxUrl}`);
    console.log(`Receipt: ${answer.receiptUrl}`);
  } finally {
    server?.close();
    runtime?.close();
  }
}

main().catch((error: unknown) => {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
