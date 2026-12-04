import type { Client } from "@hiero-ledger/sdk";
import { ENV_PATH, loadConfig } from "../config.js";
import {
  createHederaClient,
  fetchAccountBalances,
  hashScanAccountUrl,
  hashScanTopicUrl,
  lookupAccountByEvmAddress,
} from "../chains/hedera/client.js";
import { associateHtsToken, createHcsTopic } from "../chains/hedera/hcs.js";
import { updateEnvFile } from "./env-file.js";

const NETWORK = "hedera:mainnet";
const SEED = {
  MAINNET_SEED_TX_ID: "0.0.1182392-1796412411-612787500",
  MAINNET_SEED_AMOUNT_HBAR: "13",
  MAINNET_SEED_TIMESTAMP: "2026-12-04T19:26:56.557Z",
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const config = loadConfig();
const { mainnetAgentEvmAddress, mainnetAgentPrivateKey, mainnetBuyerEvmAddress, mainnetBuyerPrivateKey } = config;
if (!mainnetAgentEvmAddress || !mainnetAgentPrivateKey || !mainnetBuyerEvmAddress || !mainnetBuyerPrivateKey) {
  fail("Missing mainnet keys in .env. Run `pnpm keygen:mainnet` first.");
}

const agentId = await lookupAccountByEvmAddress(config.mainnetMirrorUrl, mainnetAgentEvmAddress);
const buyerId = await lookupAccountByEvmAddress(config.mainnetMirrorUrl, mainnetBuyerEvmAddress);
if (!agentId || !buyerId) fail("A mainnet account does not exist yet. Send HBAR to both EVM addresses and rerun.");

const agentClient = createHederaClient(agentId, mainnetAgentPrivateKey, NETWORK);
const buyerClient = createHederaClient(buyerId, mainnetBuyerPrivateKey, NETWORK);

async function associate(client: Client, accountId: string, label: string): Promise<void> {
  const result = await associateHtsToken(client, accountId, config.mainnetUsdcTokenId, NETWORK);
  console.log(
    result.alreadyAssociated
      ? `${label} already associated with ${config.mainnetUsdcTokenId}`
      : `${label} associated with ${config.mainnetUsdcTokenId}: ${result.hashScanUrl}`,
  );
}

await associate(agentClient, agentId, "Agent");
await associate(buyerClient, buyerId, "Buyer");

async function ensureTopic(existingId: string | undefined, memo: string): Promise<string> {
  if (existingId) return existingId;
  const created = await createHcsTopic(agentClient, memo, NETWORK);
  console.log(`Created topic ${created.topicId}: ${created.hashScanUrl}`);
  return created.topicId;
}

const answersTopicId = await ensureTopic(config.mainnetHcsAnswersTopicId, "Vouch mainnet: verified market data answers");
const ledgerTopicId = await ensureTopic(config.mainnetHcsLedgerTopicId, "Vouch mainnet: revenue and cost ledger");

updateEnvFile(ENV_PATH, {
  MAINNET_AGENT_ACCOUNT_ID: agentId,
  MAINNET_BUYER_ACCOUNT_ID: buyerId,
  MAINNET_BUILDER_ACCOUNTS: `${agentId},${buyerId}`,
  MAINNET_HCS_ANSWERS_TOPIC_ID: answersTopicId,
  MAINNET_HCS_LEDGER_TOPIC_ID: ledgerTopicId,
  ...SEED,
});

for (const [label, id] of [["Agent", agentId], ["Buyer", buyerId]] as const) {
  const balances = await fetchAccountBalances(config.mainnetMirrorUrl, id, config.mainnetUsdcTokenId);
  console.log(`${label} ${id}: ${balances.hbar.toFixed(4)} HBAR, ${balances.usdc} USDC ${hashScanAccountUrl(id, NETWORK)}`);
}
console.log(`Answers topic: ${answersTopicId} ${hashScanTopicUrl(answersTopicId, NETWORK)}`);
console.log(`Ledger topic:  ${ledgerTopicId} ${hashScanTopicUrl(ledgerTopicId, NETWORK)}`);

agentClient.close();
buyerClient.close();
