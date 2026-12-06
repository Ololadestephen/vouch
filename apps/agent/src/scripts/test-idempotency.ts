import { randomUUID } from "node:crypto";
import { createBuyerClient } from "../chains/hedera/buyer.js";
import { hashScanTxUrl, waitForTransaction } from "../chains/hedera/client.js";
import { loadConfig } from "../config.js";
import { consoleCheck as check } from "./console-check.js";

type Json = Record<string, any>;

const SETTLE_WAIT_MS = 5000;

const config = loadConfig();
const { buyerAccountId, agentAccountId, usdcTokenId, mirrorUrl } = config;
if (!buyerAccountId || !agentAccountId) throw new Error("Run `pnpm bootstrap:hedera` first");
const url = process.argv[2] ?? "https://usevouch.fly.dev/v1/price?pair=HBAR-USDC";

const startEpochSec = Math.floor(Date.now() / 1000) - 1;
const key = randomUUID();
const headers = { "Idempotency-Key": key };

const unpaid = await fetch(url, { headers });
check(unpaid.status === 402, "unpaid request with an Idempotency-Key returns HTTP 402");

const { httpClient, payFetch } = createBuyerClient(config, "hedera:testnet");
const paid = await payFetch(url, { headers });
check(paid.status === 200, `paid request returns HTTP 200 (got ${paid.status})`);
const first = (await paid.json()) as Json;
const settlement = httpClient.getPaymentSettleResponse((name) => paid.headers.get(name));
check(paid.headers.get("Idempotency-Replayed") === null, "the first paid answer is not a replay");

const replayWithoutPayment = await fetch(url, { headers });
const replay1 = (await replayWithoutPayment.json()) as Json;
check(replayWithoutPayment.status === 200, "retry without a payment header returns HTTP 200");
check(replayWithoutPayment.headers.get("Idempotency-Replayed") === "true", "retry is marked Idempotency-Replayed: true");
check(replay1.receiptId === first.receiptId, "retry returns the same receiptId");

const required = httpClient.getPaymentRequiredResponse((name) => unpaid.headers.get(name));
const freshPayment = httpClient.encodePaymentSignatureHeader(await httpClient.createPaymentPayload(required));
const replayWithPayment = await fetch(url, { headers: { ...headers, ...freshPayment } });
const replay2 = (await replayWithPayment.json()) as Json;
check(replayWithPayment.status === 200, "retry with a fresh payment signature returns HTTP 200");
check(replayWithPayment.headers.get("Idempotency-Replayed") === "true", "that retry is also marked as a replay");
check(replay2.receiptId === first.receiptId, "that retry returns the same receiptId");

await new Promise((resolve) => setTimeout(resolve, SETTLE_WAIT_MS));
await waitForTransaction(mirrorUrl, settlement.transaction);
const query = `/api/v1/transactions?account.id=${buyerAccountId}&timestamp=gte:${startEpochSec}&transactiontype=CRYPTOTRANSFER&limit=100`;
const body = (await (await fetch(`${mirrorUrl}${query}`)).json()) as { transactions?: Json[] };
const settled = (body.transactions ?? []).filter(
  (tx) =>
    tx.result === "SUCCESS" &&
    (tx.token_transfers ?? []).some((t: Json) => t.token_id === usdcTokenId && t.account === buyerAccountId && t.amount < 0) &&
    (tx.token_transfers ?? []).some((t: Json) => t.token_id === usdcTokenId && t.account === agentAccountId && t.amount > 0),
);
check(settled.length === 1, `exactly one USDC payment from ${buyerAccountId} to ${agentAccountId} settled (found ${settled.length})`);

console.log(`Payment: ${hashScanTxUrl(settlement.transaction)}`);
console.log(`Receipt: ${first.receiptUrl}`);
console.log(`Replay statuses: ${replayWithoutPayment.status} (no payment), ${replayWithPayment.status} (fresh payment signature)`);
console.log(`Mirror Node settled payments since test start: ${settled.length}`);
