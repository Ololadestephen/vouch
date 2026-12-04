import { config as loadDotenv } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const ENV_PATH = `${REPO_ROOT}.env`;

const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const entityId = z.string().regex(/^\d+\.\d+\.\d+$/, "expected a Hedera id like 0.0.1234");
const optionalEntityId = z.preprocess((value) => (value === "" ? undefined : value), entityId.optional());
const evmAddress = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/, "expected a 0x-prefixed 20-byte EVM address")
    .optional(),
);

const envSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(4021),
  PUBLIC_BASE_URL: z.url().default("http://localhost:4021"),
  HEDERA_NETWORK: z.literal("hedera:testnet").default("hedera:testnet"),
  HEDERA_MIRROR_URL: z.url().default("https://testnet.mirrornode.hedera.com"),
  BLOCKY402_URL: z.url().default("https://api.testnet.blocky402.com"),
  USDC_TOKEN_ID: entityId.default("0.0.429274"),
  PRICE_USDC_ATOMIC: z.string().regex(/^[1-9]\d*$/, "expected a positive integer").default("5000"),
  AGENT_ACCOUNT_ID: optionalEntityId,
  AGENT_PRIVATE_KEY: optionalString,
  AGENT_EVM_ADDRESS: evmAddress,
  BUYER_ACCOUNT_ID: optionalEntityId,
  BUYER_PRIVATE_KEY: optionalString,
  BUYER_EVM_ADDRESS: evmAddress,
  BUILDER_ACCOUNTS: optionalString,
  HCS_ANSWERS_TOPIC_ID: optionalEntityId,
  HCS_LEDGER_TOPIC_ID: optionalEntityId,
  ENS_NAME: optionalString,
  ERC8004_AGENT_ID: optionalString,
  ERC8004_REGISTER_TX: optionalString,
  ENS_RESOLVER_ADDRESS: evmAddress,
  ENS_OWNER_ADDRESS: evmAddress,
  ENS_OWNER_PRIVATE_KEY: optionalString,
  SEPOLIA_RPC_URL: z.url().default("https://ethereum-sepolia-rpc.publicnode.com"),
  HEDERA_JSON_RPC_URL: z.url().default("https://testnet.hashio.io/api"),
  TACHI_RPC_URL: z.url().default("https://rpc-signet.tachibtc.com"),
  TACHI_AGENT_PRIVATE_KEY: optionalString,
  TACHI_AGENT_PUBKEY: optionalString,
  TACHI_AGENT_SIGNET_ADDRESS: optionalString,
  TACHI_AGENT_EVM_ADDRESS: optionalString,
  TACHI_BUYER_PRIVATE_KEY: optionalString,
  TACHI_BUYER_PUBKEY: optionalString,
  TACHI_BUYER_SIGNET_ADDRESS: optionalString,
  TACHI_BUYER_EVM_ADDRESS: optionalString,
  TACHI_TOKEN_ADDRESS: optionalString,
  TACHI_BILLING_ADDRESS: optionalString,
  ORACLE7_URL: z.url().default("https://oracle7-production.up.railway.app"),
  TYPESAFE_API_KEY: optionalString,
  TYPESAFE_API_URL: z.url().default("https://api.typesafe.ai"),
  TYPESAFE_MODEL: z.string().min(1).default("jev-latest"),
  NEARAI_API_KEY: optionalString,
  NEARAI_API_URL: z.url().default("https://cloud-api.near.ai/v1"),
  NEARAI_MODEL_A: z.string().min(1).default("Qwen/Qwen3.8-27B"),
  NEARAI_MODEL_B: z.string().min(1).default("z-ai/glm-5.3-flash"),
  HOL_UAID: optionalString,
  AGENTBAZAAR_AGENT_ID: optionalString,
  SEED_TX_ID: optionalString,
  SEED_AMOUNT_HBAR: z.preprocess((value) => (value === "" ? undefined : value), z.coerce.number().positive().optional()),
  SEED_TIMESTAMP: optionalString,
  SQLITE_PATH: z.string().min(1).default("data/vouch.sqlite"),
  MAINNET_MIRROR_URL: z.url().default("https://mainnet.mirrornode.hedera.com"),
  MAINNET_BLOCKY402_URL: z.url().default("https://api.blocky402.com"),
  MAINNET_USDC_TOKEN_ID: entityId.default("0.0.456858"),
  MAINNET_SQLITE_PATH: z.string().min(1).default("data/vouch-mainnet.sqlite"),
  MAINNET_AGENT_ACCOUNT_ID: optionalEntityId,
  MAINNET_AGENT_PRIVATE_KEY: optionalString,
  MAINNET_AGENT_EVM_ADDRESS: evmAddress,
  MAINNET_BUYER_ACCOUNT_ID: optionalEntityId,
  MAINNET_BUYER_PRIVATE_KEY: optionalString,
  MAINNET_BUYER_EVM_ADDRESS: evmAddress,
  MAINNET_HCS_ANSWERS_TOPIC_ID: optionalEntityId,
  MAINNET_HCS_LEDGER_TOPIC_ID: optionalEntityId,
  MAINNET_SEED_TX_ID: optionalString,
  MAINNET_SEED_TIMESTAMP: optionalString,
  MAINNET_ERC8004_AGENT_ID: optionalString,
  MAINNET_ERC8004_REGISTRY: optionalString,
  MAINNET_BUILDER_ACCOUNTS: optionalString,
  MAINNET_SEED_AMOUNT_HBAR: z.preprocess((value) => (value === "" ? undefined : value), z.coerce.number().positive().optional()),
});

export type AgentConfig = {
  port: number;
  publicBaseUrl: string;
  network: "hedera:testnet";
  mirrorUrl: string;
  blocky402Url: string;
  usdcTokenId: string;
  priceUsdcAtomic: string;
  agentAccountId?: string;
  agentPrivateKey?: string;
  agentEvmAddress?: string;
  buyerAccountId?: string;
  buyerPrivateKey?: string;
  buyerEvmAddress?: string;
  builderAccounts: string[];
  hcsAnswersTopicId?: string;
  hcsLedgerTopicId?: string;
  ensName?: string;
  erc8004AgentId?: string;
  erc8004RegisterTx?: string;
  ensResolverAddress?: string;
  ensOwnerAddress?: string;
  ensOwnerPrivateKey?: string;
  sepoliaRpcUrl: string;
  hederaJsonRpcUrl: string;
  tachiRpcUrl: string;
  tachiAgentPrivateKey?: string;
  tachiAgentPubkey?: string;
  tachiAgentSignetAddress?: string;
  tachiAgentEvmAddress?: string;
  tachiBuyerPrivateKey?: string;
  tachiBuyerPubkey?: string;
  tachiBuyerSignetAddress?: string;
  tachiBuyerEvmAddress?: string;
  tachiTokenAddress?: string;
  tachiBillingAddress?: string;
  oracle7Url: string;
  typesafeApiKey?: string;
  typesafeApiUrl: string;
  typesafeModel: string;
  nearaiApiKey?: string;
  nearaiApiUrl: string;
  nearaiModelA: string;
  nearaiModelB: string;
  holUaid?: string;
  agentBazaarAgentId?: string;
  seedTxId?: string;
  seedAmountHbar?: number;
  seedTimestamp?: string;
  mainnetMirrorUrl: string;
  mainnetBlocky402Url: string;
  mainnetUsdcTokenId: string;
  mainnetSqlitePath: string;
  mainnetAgentAccountId?: string;
  mainnetAgentPrivateKey?: string;
  mainnetAgentEvmAddress?: string;
  mainnetBuyerAccountId?: string;
  mainnetBuyerPrivateKey?: string;
  mainnetBuyerEvmAddress?: string;
  mainnetHcsAnswersTopicId?: string;
  mainnetHcsLedgerTopicId?: string;
  mainnetSeedTxId?: string;
  mainnetSeedTimestamp?: string;
  mainnetErc8004AgentId?: string;
  mainnetErc8004Registry?: string;
  mainnetBuilderAccounts: string[];
  mainnetSeedAmountHbar?: number;
  sqlitePath: string;
};

export function parseConfig(env: Record<string, string | undefined>): AgentConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${issues}`);
  }
  const e = parsed.data;
  return {
    port: e.PORT,
    publicBaseUrl: e.PUBLIC_BASE_URL.replace(/\/$/, ""),
    network: e.HEDERA_NETWORK,
    mirrorUrl: e.HEDERA_MIRROR_URL.replace(/\/$/, ""),
    blocky402Url: e.BLOCKY402_URL.replace(/\/$/, ""),
    usdcTokenId: e.USDC_TOKEN_ID,
    priceUsdcAtomic: e.PRICE_USDC_ATOMIC,
    agentAccountId: e.AGENT_ACCOUNT_ID,
    agentPrivateKey: e.AGENT_PRIVATE_KEY,
    agentEvmAddress: e.AGENT_EVM_ADDRESS,
    buyerAccountId: e.BUYER_ACCOUNT_ID,
    buyerPrivateKey: e.BUYER_PRIVATE_KEY,
    buyerEvmAddress: e.BUYER_EVM_ADDRESS,
    builderAccounts: (e.BUILDER_ACCOUNTS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
    hcsAnswersTopicId: e.HCS_ANSWERS_TOPIC_ID,
    hcsLedgerTopicId: e.HCS_LEDGER_TOPIC_ID,
    ensName: e.ENS_NAME,
    erc8004AgentId: e.ERC8004_AGENT_ID,
    erc8004RegisterTx: e.ERC8004_REGISTER_TX,
    ensResolverAddress: e.ENS_RESOLVER_ADDRESS,
    ensOwnerAddress: e.ENS_OWNER_ADDRESS,
    ensOwnerPrivateKey: e.ENS_OWNER_PRIVATE_KEY,
    sepoliaRpcUrl: e.SEPOLIA_RPC_URL,
    hederaJsonRpcUrl: e.HEDERA_JSON_RPC_URL,
    tachiRpcUrl: e.TACHI_RPC_URL,
    tachiAgentPrivateKey: e.TACHI_AGENT_PRIVATE_KEY,
    tachiAgentPubkey: e.TACHI_AGENT_PUBKEY,
    tachiAgentSignetAddress: e.TACHI_AGENT_SIGNET_ADDRESS,
    tachiAgentEvmAddress: e.TACHI_AGENT_EVM_ADDRESS,
    tachiBuyerPrivateKey: e.TACHI_BUYER_PRIVATE_KEY,
    tachiBuyerPubkey: e.TACHI_BUYER_PUBKEY,
    tachiBuyerSignetAddress: e.TACHI_BUYER_SIGNET_ADDRESS,
    tachiBuyerEvmAddress: e.TACHI_BUYER_EVM_ADDRESS,
    tachiTokenAddress: e.TACHI_TOKEN_ADDRESS,
    tachiBillingAddress: e.TACHI_BILLING_ADDRESS,
    oracle7Url: e.ORACLE7_URL.replace(/\/$/, ""),
    typesafeApiKey: e.TYPESAFE_API_KEY,
    typesafeApiUrl: e.TYPESAFE_API_URL.replace(/\/$/, ""),
    typesafeModel: e.TYPESAFE_MODEL,
    nearaiApiKey: e.NEARAI_API_KEY,
    nearaiApiUrl: e.NEARAI_API_URL.replace(/\/$/, ""),
    nearaiModelA: e.NEARAI_MODEL_A,
    nearaiModelB: e.NEARAI_MODEL_B,
    holUaid: e.HOL_UAID,
    agentBazaarAgentId: e.AGENTBAZAAR_AGENT_ID,
    seedTxId: e.SEED_TX_ID,
    seedAmountHbar: e.SEED_AMOUNT_HBAR,
    seedTimestamp: e.SEED_TIMESTAMP,
    mainnetMirrorUrl: e.MAINNET_MIRROR_URL.replace(/\/$/, ""),
    mainnetBlocky402Url: e.MAINNET_BLOCKY402_URL.replace(/\/$/, ""),
    mainnetUsdcTokenId: e.MAINNET_USDC_TOKEN_ID,
    mainnetSqlitePath: e.MAINNET_SQLITE_PATH === ":memory:" ? e.MAINNET_SQLITE_PATH : resolve(REPO_ROOT, e.MAINNET_SQLITE_PATH),
    mainnetAgentAccountId: e.MAINNET_AGENT_ACCOUNT_ID,
    mainnetAgentPrivateKey: e.MAINNET_AGENT_PRIVATE_KEY,
    mainnetAgentEvmAddress: e.MAINNET_AGENT_EVM_ADDRESS,
    mainnetBuyerAccountId: e.MAINNET_BUYER_ACCOUNT_ID,
    mainnetBuyerPrivateKey: e.MAINNET_BUYER_PRIVATE_KEY,
    mainnetBuyerEvmAddress: e.MAINNET_BUYER_EVM_ADDRESS,
    mainnetHcsAnswersTopicId: e.MAINNET_HCS_ANSWERS_TOPIC_ID,
    mainnetHcsLedgerTopicId: e.MAINNET_HCS_LEDGER_TOPIC_ID,
    mainnetSeedTxId: e.MAINNET_SEED_TX_ID,
    mainnetSeedTimestamp: e.MAINNET_SEED_TIMESTAMP,
    mainnetErc8004AgentId: e.MAINNET_ERC8004_AGENT_ID,
    mainnetErc8004Registry: e.MAINNET_ERC8004_REGISTRY,
    mainnetBuilderAccounts: (e.MAINNET_BUILDER_ACCOUNTS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
    mainnetSeedAmountHbar: e.MAINNET_SEED_AMOUNT_HBAR,
    sqlitePath: e.SQLITE_PATH === ":memory:" ? e.SQLITE_PATH : resolve(REPO_ROOT, e.SQLITE_PATH),
  };
}

export function loadConfig(): AgentConfig {
  loadDotenv({ path: ENV_PATH, quiet: true });
  return parseConfig(process.env);
}
