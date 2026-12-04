import type { Client } from "@hiero-ledger/sdk";
import { ENV_PATH, loadConfig } from "../config.js";
import {
  createHederaClient,
  hashScanAccountUrl,
  hashScanTopicUrl,
  lookupAccountByEvmAddress,
} from "../chains/hedera/client.js";
import { associateHtsToken, createHcsTopic } from "../chains/hedera/hcs.js";
import { updateEnvFile } from "./env-file.js";

const FAUCET_URL = "https://portal.hedera.com/faucet";
const USDC_FAUCET_URL = "https://faucet.circle.com/";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const config = loadConfig();
const { agentEvmAddress, agentPrivateKey, buyerEvmAddress, buyerPrivateKey } = config;
if (!agentEvmAddress || !agentPrivateKey || !buyerEvmAddress || !buyerPrivateKey) {
  fail("Missing keys in .env. Run `pnpm keygen` first.");
}

const agentId = await lookupAccountByEvmAddress(config.mirrorUrl, agentEvmAddress);
const buyerId = await lookupAccountByEvmAddress(config.mirrorUrl, buyerEvmAddress);
const unfunded = [
  ...(agentId ? [] : [`agent ${agentEvmAddress}`]),
  ...(buyerId ? [] : [`buyer ${buyerEvmAddress}`]),
];
if (!agentId || !buyerId) {
  fail(`Not on Hedera testnet yet: ${unfunded.join(", ")}. Send HBAR from ${FAUCET_URL} and rerun.`);
}

const agentClient = createHederaClient(agentId, agentPrivateKey);
const buyerClient = createHederaClient(buyerId, buyerPrivateKey);

async function associate(client: Client, accountId: string, label: string): Promise<void> {
  const result = await associateHtsToken(client, accountId, config.usdcTokenId);
  console.log(
    result.alreadyAssociated
      ? `${label} already associated with ${config.usdcTokenId}`
      : `${label} associated with ${config.usdcTokenId}: ${result.hashScanUrl}`,
  );
}

await associate(agentClient, agentId, "Agent");
await associate(buyerClient, buyerId, "Buyer");

async function ensureTopic(existingId: string | undefined, memo: string): Promise<string> {
  if (existingId) return existingId;
  const created = await createHcsTopic(agentClient, memo);
  console.log(`Created topic ${created.topicId}: ${created.hashScanUrl}`);
  return created.topicId;
}

const answersTopicId = await ensureTopic(config.hcsAnswersTopicId, "Vouch: verified market data answers");
const ledgerTopicId = await ensureTopic(config.hcsLedgerTopicId, "Vouch: revenue and cost ledger");

updateEnvFile(ENV_PATH, {
  AGENT_ACCOUNT_ID: agentId,
  BUYER_ACCOUNT_ID: buyerId,
  BUILDER_ACCOUNTS: `${agentId},${buyerId}`,
  HCS_ANSWERS_TOPIC_ID: answersTopicId,
  HCS_LEDGER_TOPIC_ID: ledgerTopicId,
});

console.log(`\nAgent account: ${agentId} ${hashScanAccountUrl(agentId)}`);
console.log(`Buyer account: ${buyerId} ${hashScanAccountUrl(buyerId)}`);
console.log(`Answers topic: ${answersTopicId} ${hashScanTopicUrl(answersTopicId)}`);
console.log(`Ledger topic:  ${ledgerTopicId} ${hashScanTopicUrl(ledgerTopicId)}`);
console.log(`\nNext: get testnet USDC (${config.usdcTokenId}) for the buyer at ${USDC_FAUCET_URL}, then run: pnpm test:x402`);

agentClient.close();
buyerClient.close();
