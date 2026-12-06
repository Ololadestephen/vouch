import { createPublicClient, createWalletClient, formatEther, http, parseEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { ENV_PATH, loadConfig } from "../config.js";
import { buildVouchEnsRecords, resolveVouchEnsIdentity } from "../identity/ens.js";
import { type EnsClients, deployVouchResolver, isLabelAvailable, refreshRecords, registerLabel } from "../identity/ens-register.js";
import { updateEnvFile } from "./env-file.js";

const MIN_ETH = parseEther("0.005");
const PRIMARY_LABEL = "vouch";
const FALLBACK_LABEL = "vouchdata";
const etherscanTx = (hash: string) => `https://sepolia.etherscan.io/tx/${hash}`;

const config = loadConfig();
const { ensOwnerPrivateKey, ensOwnerAddress, agentEvmAddress, agentAccountId, erc8004AgentId } = config;
if (!ensOwnerPrivateKey || !ensOwnerAddress || !agentEvmAddress || !agentAccountId || !erc8004AgentId) {
  throw new Error("Need ENS_OWNER_*, AGENT_EVM_ADDRESS, AGENT_ACCOUNT_ID and ERC8004_AGENT_ID in .env (run keygen:ens and register:erc8004)");
}
const webUrlFlag = process.argv.indexOf("--web-url");
const webUrl = webUrlFlag === -1 ? undefined : process.argv[webUrlFlag + 1];

const account = privateKeyToAccount(ensOwnerPrivateKey as `0x${string}`);
const publicClient = createPublicClient({ chain: sepolia, transport: http(config.sepoliaRpcUrl) });
const clients = {
  publicClient,
  wallet: createWalletClient({ account, chain: sepolia, transport: http(config.sepoliaRpcUrl) }),
} as unknown as EnsClients;

const balance = await publicClient.getBalance({ address: account.address });
if (balance < MIN_ETH) {
  console.log(`Owner ${account.address} has ${formatEther(balance)} Sepolia ETH; fund it with at least ${formatEther(MIN_ETH)} and rerun.`);
  process.exit(1);
}

const label =
  config.ensName?.replace(/\.eth$/, "") ?? ((await isLabelAvailable(publicClient, PRIMARY_LABEL)) ? PRIMARY_LABEL : FALLBACK_LABEL);
const ensName = `${label}.eth`;
const records = buildVouchEnsRecords({
  ensName,
  publicBaseUrl: config.publicBaseUrl,
  erc8004AgentId,
  agentAccountId,
  agentEvmAddress: agentEvmAddress as `0x${string}`,
  mainnetAgentAccountId: config.mainnetAgentAccountId,
  holUaid: config.holUaid,
  webUrl,
});

const txs: string[] = [];
if (config.ensName && config.ensResolverAddress) {
  txs.push(
    ...(await refreshRecords(clients, {
      resolverAddress: config.ensResolverAddress as `0x${string}`,
      agentAddress: agentEvmAddress as `0x${string}`,
      resolverCalls: records.resolverCalls,
    })),
  );
  console.log(`Refreshed records on ${ensName}`);
} else {
  const { resolverAddress, txHash } = await deployVouchResolver(clients, {
    agentAddress: agentEvmAddress as `0x${string}`,
    resolverCalls: records.resolverCalls,
  });
  txs.push(txHash, ...(await registerLabel(clients, { label, resolverAddress })));
  updateEnvFile(ENV_PATH, { ENS_NAME: ensName, ENS_RESOLVER_ADDRESS: resolverAddress });
  console.log(`Registered ${ensName} with resolver ${resolverAddress}`);
}

const identity = await resolveVouchEnsIdentity({
  rpcUrl: config.sepoliaRpcUrl,
  ensName,
  erc8004AgentId,
  agentEvmAddress: agentEvmAddress as `0x${string}`,
});
for (const hash of txs) console.log(`Tx: ${etherscanTx(hash)}`);
console.log(`Resolves: ${identity.resolved}, ENSIP-25 verified: ${identity.ensip25Verified}, EAC delegated to agent: ${identity.eacDelegatedToAgent}`);
console.log(`ENS Explorer: ${identity.explorerUrl}`);
