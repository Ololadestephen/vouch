import { setTimeout } from "node:timers/promises";
import type { BooksResponse } from "../../books/types.js";
import type { AgentConfig } from "../../config.js";
import type { AgentRuntime } from "../../runtime.js";
import { hashScanTxUrl, mirrorTopicMessageUrl, waitForTopicMessage, waitForTransaction } from "./client.js";
import { tryParseJson } from "../../util/json.js";

const SETTLE_DELAY_MS = 200;
const MIN_BATCHED_EVENTS = 3;

export type Check = (condition: boolean, message: string) => void;

export type LedgerProof = {
  revenueTxUrl: string;
  oracleCostTxId: string;
  oracleCostTxUrl: string;
  oracleCostUsd: number;
  oracleCostTinybars: string;
  hcsFeeUsd: number;
  batch: { count: number; sequenceNumber: number; transactionId: string; hashScanUrl: string; mirrorMessageUrl: string };
  margin: BooksResponse["marginPerSale"][number];
  summary: BooksResponse["summary"];
};

async function getJson<T>(url: string): Promise<T> {
  return (await (await fetch(url)).json()) as T;
}

export async function verifyLedgerAndBooks(input: {
  config: AgentConfig;
  runtime: AgentRuntime;
  baseUrl: string;
  check: Check;
  paymentTxId: string;
}): Promise<LedgerProof> {
  const { config, runtime, baseUrl, check, paymentTxId } = input;
  const ledgerTopicId = config.hcsLedgerTopicId ?? "";

  await setTimeout(SETTLE_DELAY_MS);
  const flush = await runtime.books.flushLedger();
  check(flush !== null, "ledger events were flushed to HCS");
  if (!flush) throw new Error("ledger flush returned nothing");
  check(flush.hcs.topicId === ledgerTopicId, `ledger batch written to HCS topic ${ledgerTopicId}`);
  check(flush.count >= MIN_BATCHED_EVENTS, `ledger batch holds ${flush.count} events (sale, oracle7 cost, HCS fee)`);

  const onChain = await waitForTopicMessage(config.mirrorUrl, ledgerTopicId, flush.hcs.sequenceNumber);
  const batch = (tryParseJson(onChain?.message ?? "{}") ?? {}) as { type?: string; count?: number };
  check(batch.type === "ledger_batch" && batch.count === flush.count, "ledger batch is readable on the mirror node");

  const books = await getJson<BooksResponse>(`${baseUrl}/v1/books`);
  const sequence = flush.hcs.sequenceNumber;
  const sale = books.entries.find((e) => e.category === "x402_sale");
  const cost = books.entries.find((e) => e.category === "oracle7_quote");
  const fee = books.entries.find((e) => e.category === "hcs_answer_fee");
  check(sale?.type === "revenue" && sale.txId === paymentTxId, "books list the x402 sale with its payment transaction");
  check(sale?.hcsSequenceNumber === sequence, "sale is anchored in the HCS ledger batch");
  check(cost?.type === "cost" && cost.txId !== null && cost.hcsSequenceNumber === sequence, "books list the paid oracle7 cost, anchored in the batch");
  check(fee?.type === "fee" && fee.hcsSequenceNumber === sequence, "books list the HCS answer fee, anchored in the batch");
  if (!sale || !cost || !fee || !cost.txId) throw new Error("books are missing expected entries");

  const costTx = await waitForTransaction(config.mirrorUrl, cost.txId);
  check(costTx?.result === "SUCCESS", "oracle7 cost transaction reached consensus on Hedera testnet");

  const [margin] = books.marginPerSale;
  check(books.marginPerSale.length === 1 && (margin?.marginUsd ?? 0) > 0, `the sale cleared its costs (margin ${margin?.marginUsd})`);
  if (!margin) throw new Error("no margin row");

  const csv = await fetch(`${baseUrl}/v1/books.csv`);
  check(csv.status === 200 && (csv.headers.get("content-type") ?? "").includes("text/csv"), "books CSV export is served");
  check((await csv.text()).startsWith("id,timestamp,type"), "books CSV has the expected header");

  return {
    revenueTxUrl: hashScanTxUrl(paymentTxId),
    oracleCostTxId: cost.txId,
    oracleCostTxUrl: hashScanTxUrl(cost.txId),
    oracleCostUsd: cost.amountUsd,
    oracleCostTinybars: cost.amountAtomic,
    hcsFeeUsd: fee.amountUsd,
    batch: {
      count: flush.count,
      sequenceNumber: sequence,
      transactionId: flush.hcs.transactionId,
      hashScanUrl: hashScanTxUrl(flush.hcs.transactionId),
      mirrorMessageUrl: mirrorTopicMessageUrl(config.mirrorUrl, ledgerTopicId, sequence),
    },
    margin,
    summary: books.summary,
  };
}
