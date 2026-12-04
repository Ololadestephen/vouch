import { registerOrVerifyAgentIdentity } from "../chains/hedera/erc8004.js";
import { hashScanTxUrl } from "../chains/hedera/client.js";
import { ENV_PATH, loadConfig } from "../config.js";
import { HEDERA_TESTNET_CHAIN_ID, HEDERA_TESTNET_ERC8004_REGISTRY } from "../identity/erc7930.js";
import { updateEnvFile } from "./env-file.js";

const config = loadConfig();
if (!config.agentPrivateKey) throw new Error("Run `pnpm keygen` and `pnpm bootstrap:hedera` first");

const result = await registerOrVerifyAgentIdentity({
  rpcUrl: config.hederaJsonRpcUrl,
  agentPrivateKey: config.agentPrivateKey,
  agentUri: `${config.publicBaseUrl}/.well-known/erc8004.json`,
  existingAgentId: config.erc8004AgentId,
});

if (result.txHash) updateEnvFile(ENV_PATH, { ERC8004_AGENT_ID: result.agentId, ERC8004_REGISTER_TX: result.txHash });

console.log(`${result.minted ? "Registered" : "Verified existing registration"}: agentId ${result.agentId}`);
console.log(`agentRegistry: eip155:${HEDERA_TESTNET_CHAIN_ID}:${HEDERA_TESTNET_ERC8004_REGISTRY}`);
console.log(`ownerOf: ${result.owner}`);
console.log(`tokenURI: ${result.tokenUri}`);
if (result.txHash) console.log(`Transaction: ${hashScanTxUrl(result.txHash)}`);
if (result.updateTxHash) console.log(`tokenURI updated via setAgentURI: ${hashScanTxUrl(result.updateTxHash)}`);
