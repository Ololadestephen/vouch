import { HederaBuilder } from "@hashgraph/hedera-agent-kit";
import {
  type Client,
  type Transaction,
  type TransactionReceipt,
  type TransactionResponse,
  Status,
  TokenAssociateTransaction,
} from "@hiero-ledger/sdk";
import type { LedgerBatchPublisher } from "../../ledger/batcher.js";
import type { AnswerHcsEnvelope, AnswersPublisher } from "../../receipts/service.js";
import { type HederaNetwork, hashScanTxUrl } from "./client.js";

export type TopicCreated = { topicId: string; transactionId: string; hashScanUrl: string };
export type MessageSubmitted = { sequenceNumber: number; transactionId: string; hashScanUrl: string };
export type TokenAssociation = {
  alreadyAssociated: boolean;
  transactionId?: string;
  hashScanUrl?: string;
};

async function executeAndConfirm(
  client: Client,
  tx: Transaction,
): Promise<{ receipt: TransactionReceipt; transactionId: string }> {
  const response: TransactionResponse = await tx.execute(client);
  const receipt = await response.getReceipt(client);
  return { receipt, transactionId: response.transactionId.toString() };
}

function operatorAccountId(client: Client): string {
  if (!client.operatorAccountId) throw new Error("Hedera client has no operator account");
  return client.operatorAccountId.toString();
}

export async function createHcsTopic(client: Client, memo: string, network: HederaNetwork = "hedera:testnet"): Promise<TopicCreated> {
  const tx = HederaBuilder.createTopic({
    topicMemo: memo,
    autoRenewAccountId: operatorAccountId(client),
  });
  const { receipt, transactionId } = await executeAndConfirm(client, tx);
  if (!receipt.topicId) throw new Error("Topic creation returned no topic id");
  return { topicId: receipt.topicId.toString(), transactionId, hashScanUrl: hashScanTxUrl(transactionId, network) };
}

export async function submitHcsMessage(
  client: Client,
  topicId: string,
  message: string,
  network: HederaNetwork = "hedera:testnet",
): Promise<MessageSubmitted> {
  const tx = HederaBuilder.submitTopicMessage({ topicId, message });
  const { receipt, transactionId } = await executeAndConfirm(client, tx);
  return {
    sequenceNumber: Number(receipt.topicSequenceNumber),
    transactionId,
    hashScanUrl: hashScanTxUrl(transactionId, network),
  };
}

export async function associateHtsToken(
  client: Client,
  accountId: string,
  tokenId: string,
  network: HederaNetwork = "hedera:testnet",
): Promise<TokenAssociation> {
  const tx: TokenAssociateTransaction = HederaBuilder.associateToken({ accountId, tokenIds: [tokenId] });
  try {
    const { transactionId } = await executeAndConfirm(client, tx);
    return { alreadyAssociated: false, transactionId, hashScanUrl: hashScanTxUrl(transactionId, network) };
  } catch (error) {
    if (isAlreadyAssociated(error)) return { alreadyAssociated: true };
    throw error;
  }
}

function isAlreadyAssociated(error: unknown): boolean {
  const status = (error as { status?: Status }).status;
  return status?.toString() === Status.TokenAlreadyAssociatedToAccount.toString();
}

export function createHederaAnswersPublisher(client: Client, topicId: string, network: HederaNetwork = "hedera:testnet"): AnswersPublisher {
  return {
    async publishAnswer(envelope: AnswerHcsEnvelope) {
      const { sequenceNumber, transactionId } = await submitHcsMessage(client, topicId, JSON.stringify(envelope), network);
      return { topicId, sequenceNumber, transactionId };
    },
  };
}

export function createHederaLedgerPublisher(client: Client, topicId: string, network: HederaNetwork = "hedera:testnet"): LedgerBatchPublisher {
  return {
    async publishBatch(message: string) {
      const { sequenceNumber, transactionId } = await submitHcsMessage(client, topicId, message, network);
      return { topicId, sequenceNumber, transactionId };
    },
  };
}
