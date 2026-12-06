import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { loadConfig } from "../config.js";
import { buildVouchEnsRecords, resolveVouchEnsIdentity } from "../identity/ens.js";
import { type EnsClients, refreshRecords } from "../identity/ens-register.js";

const config = loadConfig();
const { ensOwnerPrivateKey, ensName, ensResolverAddress, agentEvmAddress, agentAccountId, erc8004AgentId } = config;
if (!ensOwnerPrivateKey || !ensName || !ensResolverAddress || !agentEvmAddress || !agentAccountId || !erc8004AgentId) {
  throw new Error("Need ENS_*, AGENT_EVM_ADDRESS, AGENT_ACCOUNT_ID and ERC8004_AGENT_ID in .env");
}
const publicClient = createPublicClient({ chain: sepolia, transport: http(config.sepoliaRpcUrl) });
const clients = {
  publicClient,
  wallet: createWalletClient({ account: privateKeyToAccount(ensOwnerPrivateKey as `0x${string}`), chain: sepolia, transport: http(config.sepoliaRpcUrl) }),
} as unknown as EnsClients;

const records = buildVouchEnsRecords({
  ensName,
  publicBaseUrl: config.publicBaseUrl,
  erc8004AgentId,
  agentAccountId,
  agentEvmAddress: agentEvmAddress as `0x${string}`,
  holUaid: config.holUaid,
});
const setPaymentPreference = records.resolverCalls[records.resolverCalls.length - 1];
if (!setPaymentPreference) throw new Error("no payment-preference call built");

const hashes = await refreshRecords(clients, {
  resolverAddress: ensResolverAddress as `0x${string}`,
  agentAddress: agentEvmAddress as `0x${string}`,
  resolverCalls: [setPaymentPreference],
});
for (const hash of hashes) console.log(`Tx: https://sepolia.etherscan.io/tx/${hash}`);
const identity = await resolveVouchEnsIdentity({
  rpcUrl: config.sepoliaRpcUrl,
  ensName,
  erc8004AgentId,
  agentEvmAddress: agentEvmAddress as `0x${string}`,
});
console.log(`payment-preference: ${identity.ensip31Raw}`);
console.log(identity.ensip31Decoded.map((entry) => `chain ${entry.chainId} ${entry.address ?? "native"}`).join("\n"));
