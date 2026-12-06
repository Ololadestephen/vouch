import { Client, PrivateKey } from "@hiero-ledger/sdk";
import { setTimeout } from "node:timers/promises";

export type HederaNetwork = "hedera:testnet" | "hedera:mainnet";

export function hashScanBase(network: HederaNetwork = "hedera:testnet"): string {
  return network === "hedera:mainnet" ? "https://hashscan.io/mainnet" : "https://hashscan.io/testnet";
}

export function createHederaClient(accountId: string, privateKey: string, network: HederaNetwork = "hedera:testnet"): Client {
  const client = network === "hedera:mainnet" ? Client.forMainnet() : Client.forTestnet();
  return client.setOperator(accountId, PrivateKey.fromStringECDSA(privateKey));
}

const MIRROR_TIMEOUT_MS = 10_000;

async function mirrorGet<T>(mirrorUrl: string, path: string): Promise<T | undefined> {
  const response = await fetch(`${mirrorUrl}${path}`, { signal: AbortSignal.timeout(MIRROR_TIMEOUT_MS) });
  if (response.status === 404) return undefined;
  if (!response.ok) {
    throw new Error(`Mirror node ${path} failed with HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function lookupAccountByEvmAddress(
  mirrorUrl: string,
  evmAddress: string,
): Promise<string | undefined> {
  const body = await mirrorGet<{ account?: string }>(mirrorUrl, `/api/v1/accounts/${evmAddress}`);
  return body?.account;
}

export async function isTokenAssociated(
  mirrorUrl: string,
  accountId: string,
  tokenId: string,
): Promise<boolean> {
  const body = await mirrorGet<{ tokens?: unknown[] }>(
    mirrorUrl,
    `/api/v1/accounts/${accountId}/tokens?token.id=${tokenId}`,
  );
  return (body?.tokens?.length ?? 0) > 0;
}

export type AccountBalances = { hbarTinybars: number; hbar: number; usdcAtomic: number; usdc: number };

export async function fetchAccountBalances(
  mirrorUrl: string,
  accountId: string,
  usdcTokenId: string,
): Promise<AccountBalances> {
  const account = await mirrorGet<{ balance: { balance: number } }>(mirrorUrl, `/api/v1/accounts/${accountId}`);
  if (!account) throw new Error(`Account ${accountId} not found on the mirror node`);
  const tokens = await mirrorGet<{ tokens?: { balance: number }[] }>(
    mirrorUrl,
    `/api/v1/accounts/${accountId}/tokens?token.id=${usdcTokenId}`,
  );
  const hbarTinybars = account.balance.balance;
  const usdcAtomic = tokens?.tokens?.[0]?.balance ?? 0;
  return { hbarTinybars, hbar: hbarTinybars / 1e8, usdcAtomic, usdc: usdcAtomic / 1e6 };
}

export function toMirrorTransactionId(transactionId: string): string {
  const match = /^(\d+\.\d+\.\d+)@(\d+)\.(\d+)$/.exec(transactionId);
  if (!match) return transactionId;
  return `${match[1]}-${match[2]}-${match[3]?.padStart(9, "0")}`;
}

export type MirrorTransaction = {
  transaction_id: string;
  consensus_timestamp: string;
  result: string;
  name: string;
  token_transfers?: { token_id: string; account: string; amount: number }[];
  transfers?: { account: string; amount: number }[];
};

const TOP_UP_MIN_TINYBARS = 100_000_000;
const TRANSACTION_PAGE_LIMIT = 100;

export async function countPostSeedTopUps(
  mirrorUrl: string,
  accountId: string,
  seedTimestampIso: string,
  seedTxId?: string,
): Promise<number> {
  const seedEpochSec = Date.parse(seedTimestampIso) / 1000;
  const fromSec = Math.floor(seedEpochSec) - 1;
  const body = await mirrorGet<{ transactions?: MirrorTransaction[] }>(
    mirrorUrl,
    `/api/v1/transactions?account.id=${accountId}&timestamp=gte:${fromSec}&transactiontype=CRYPTOTRANSFER&limit=${TRANSACTION_PAGE_LIMIT}`,
  );
  if (!body?.transactions) return 0;
  const seedId = seedTxId ? toMirrorTransactionId(seedTxId) : undefined;
  const topUps = body.transactions.filter(
    (transaction) =>
      transaction.result === "SUCCESS" &&
      transaction.transaction_id !== seedId &&
      Number(transaction.consensus_timestamp) > seedEpochSec &&
      (transaction.transfers ?? []).some((entry) => entry.account === accountId && entry.amount >= TOP_UP_MIN_TINYBARS),
  );
  return new Set(topUps.map((transaction) => transaction.transaction_id)).size;
}

export async function fetchTransaction(
  mirrorUrl: string,
  transactionId: string,
): Promise<MirrorTransaction | undefined> {
  const body = await mirrorGet<{ transactions?: MirrorTransaction[] }>(
    mirrorUrl,
    `/api/v1/transactions/${toMirrorTransactionId(transactionId)}`,
  );
  return body?.transactions?.[0];
}

export async function waitForTransaction(
  mirrorUrl: string,
  transactionId: string,
  attempts = 20,
  intervalMs = 3000,
): Promise<MirrorTransaction | undefined> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const transaction = await fetchTransaction(mirrorUrl, transactionId);
    if (transaction) return transaction;
    await setTimeout(intervalMs);
  }
}

export function mirrorTopicMessageUrl(mirrorUrl: string, topicId: string, sequenceNumber: number): string {
  return `${mirrorUrl}/api/v1/topics/${topicId}/messages/${sequenceNumber}`;
}

export type TopicMessage = { message: string; consensusTimestamp: string; sequenceNumber: number };

export async function fetchTopicMessage(
  mirrorUrl: string,
  topicId: string,
  sequenceNumber: number,
): Promise<TopicMessage | undefined> {
  const body = await mirrorGet<{ message: string; consensus_timestamp: string; sequence_number: number }>(
    mirrorUrl,
    `/api/v1/topics/${topicId}/messages/${sequenceNumber}`,
  );
  if (!body) return undefined;
  return {
    message: Buffer.from(body.message, "base64").toString("utf8"),
    consensusTimestamp: body.consensus_timestamp,
    sequenceNumber: body.sequence_number,
  };
}

export async function waitForTopicMessage(
  mirrorUrl: string,
  topicId: string,
  sequenceNumber: number,
  attempts = 20,
  intervalMs = 2000,
): Promise<TopicMessage | undefined> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const message = await fetchTopicMessage(mirrorUrl, topicId, sequenceNumber);
    if (message) return message;
    await setTimeout(intervalMs);
  }
}

export function hashScanTxUrl(transactionId: string, network: HederaNetwork = "hedera:testnet"): string {
  return `${hashScanBase(network)}/transaction/${toMirrorTransactionId(transactionId)}`;
}

export function hashScanTopicUrl(topicId: string, network: HederaNetwork = "hedera:testnet"): string {
  return `${hashScanBase(network)}/topic/${topicId}`;
}

export function hashScanAccountUrl(accountId: string, network: HederaNetwork = "hedera:testnet"): string {
  return `${hashScanBase(network)}/account/${accountId}`;
}
