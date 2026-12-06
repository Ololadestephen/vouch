import {
  type Hex,
  createPublicClient,
  decodeFunctionResult,
  encodeFunctionData,
  http,
  namehash,
  parseAbi,
  toHex,
} from "viem";
import { sepolia } from "viem/chains";
import { normalize, packetToBytes } from "viem/ens";
import {
  HEDERA_MAINNET_CHAIN_ID,
  HEDERA_MAINNET_USDC_EVM,
  HEDERA_TESTNET_CHAIN_ID,
  HEDERA_TESTNET_ERC8004_CONTRACT_ID,
  HEDERA_TESTNET_ERC8004_REGISTRY,
  HEDERA_TESTNET_USDC_EVM,
  PAYMENT_PREFERENCE_DATA_KEY,
  type DecodedErc7930,
  decodeEnsip31Preference,
  encodeEnsip25Key,
  encodeEnsip31Preference,
} from "./erc7930.js";

export const SEPOLIA_ETH_REGISTRAR = "0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3" as const;
export const SEPOLIA_MOCK_USDC = "0x240b0316df57887dbbe58b586508b19e633a14aa" as const;
export const SEPOLIA_PERMISSIONED_RESOLVER_IMPL = "0x115eb53f0c60696633855f90b138178fb40b2b2c" as const;
export const SEPOLIA_VERIFIABLE_FACTORY = "0xda70306c98e97ece36f997a21368e53298572991" as const;

export const ROLE_SET_ADDRESS = 1n << 0n;
export const ROLE_SET_TEXT = 1n << 4n;
export const ROLE_SET_CONTENTHASH = 1n << 8n;
export const ROLE_SET_ABI = 1n << 12n;
export const ROLE_SET_INTERFACE = 1n << 16n;
export const ROLE_SET_NAME = 1n << 20n;
export const ROLE_SET_DATA = 1n << 24n;
export const ROLE_LINK = 1n << 28n;
export const ROLE_CAN_NAME = 1n << 120n;
export const ROLE_UPGRADE = 1n << 124n;

const ADMIN_SHIFT = 128n;
const BASE_ROLES =
  ROLE_SET_ADDRESS |
  ROLE_SET_TEXT |
  ROLE_SET_CONTENTHASH |
  ROLE_SET_ABI |
  ROLE_SET_INTERFACE |
  ROLE_SET_NAME |
  ROLE_SET_DATA |
  ROLE_LINK |
  ROLE_CAN_NAME |
  ROLE_UPGRADE;

export const AGENT_DELEGATED_ROLES = ROLE_SET_TEXT | ROLE_SET_DATA;
export const OWNER_ALL_RESOLVER_ROLES = BASE_ROLES | (BASE_ROLES << ADMIN_SHIFT);

const ETH_COIN_TYPE = 60n;

export const PERMISSIONED_RESOLVER_ABI = parseAbi([
  "function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)",
  "function setAddress(bytes name, uint256 coinType, bytes value)",
  "function setText(bytes name, string key, string value)",
  "function setData(bytes name, string key, bytes value)",
  "function multicall(bytes[] data) returns (bytes[] results)",
  "function hasRoles(uint256 anyId, uint256 roleBitmap, address account) view returns (bool)",
  "function grantRootRoles(uint256 roleBitmap, address account) returns (bool)",
  "function resolve(bytes name, bytes data) view returns (bytes)",
  "function data(bytes32 node, string key) view returns (bytes)",
]);

export type VouchEnsRecordsInput = {
  ensName: string;
  publicBaseUrl: string;
  erc8004AgentId: string;
  agentAccountId: string;
  agentEvmAddress: Hex;
  mainnetAgentAccountId?: string;
  holUaid?: string;
  webUrl?: string;
};

export function dnsEncodeName(ensName: string): Hex {
  return toHex(packetToBytes(normalize(ensName)));
}

function agentContext(input: VouchEnsRecordsInput): string {
  const base = input.publicBaseUrl;
  return [
    "# Vouch",
    "AI agent on Hedera that sells checked market data and news signals to other agents, paid per call over x402 in USDC, with signed HCS receipts and public books.",
    `- Hedera account: ${input.agentAccountId} (EVM ${input.agentEvmAddress})`,
    ...(input.mainnetAgentAccountId ? [`- Hedera mainnet account: ${input.mainnetAgentAccountId}`] : []),
    `- ERC-8004: eip155:${HEDERA_TESTNET_CHAIN_ID}:${HEDERA_TESTNET_ERC8004_REGISTRY} #${input.erc8004AgentId} (contract ${HEDERA_TESTNET_ERC8004_CONTRACT_ID})`,
    ...(input.holUaid ? [`- HCS-14 UAID: ${input.holUaid}`] : []),
    "- Payments: x402 v2, USDC 0.0.429274 on Hedera testnet or USDC 0.0.456858 on Hedera mainnet via Blocky402",
    `- Endpoints: ${base}/v1/price, ${base}/v1/signal, ${base}/v1/receipt/{id}, ${base}/v1/books`,
    `- Agent card: ${base}/.well-known/agent.json`,
    "- MCP: vouch-mcp (npm @ololadestephen/vouch-client)",
  ].join("\n");
}

export function buildVouchEnsRecords(input: VouchEnsRecordsInput) {
  const base = input.publicBaseUrl;
  const ensip25Key = encodeEnsip25Key({
    chainId: HEDERA_TESTNET_CHAIN_ID,
    registry: HEDERA_TESTNET_ERC8004_REGISTRY,
    agentId: input.erc8004AgentId,
  });
  const textRecords: Record<string, string> = {
    [ensip25Key]: "1",
    "agent-context": agentContext(input),
    "agent-endpoint[a2a]": `${base}/.well-known/agent.json`,
    "agent-endpoint[ucp]": `${base}/.well-known/ucp`,
    "agent-endpoint[web]": input.webUrl ?? base,
  };
  const ensip31DataHex = encodeEnsip31Preference([
    { chainId: HEDERA_TESTNET_CHAIN_ID, address: HEDERA_TESTNET_USDC_EVM },
    { chainId: HEDERA_TESTNET_CHAIN_ID },
    { chainId: HEDERA_MAINNET_CHAIN_ID, address: HEDERA_MAINNET_USDC_EVM },
  ]);
  const dnsNameHex = dnsEncodeName(input.ensName);
  const call = (functionName: "setAddress" | "setText" | "setData", args: readonly unknown[]): Hex =>
    encodeFunctionData({ abi: PERMISSIONED_RESOLVER_ABI, functionName, args } as never);

  const resolverCalls: Hex[] = [
    call("setAddress", [dnsNameHex, ETH_COIN_TYPE, input.agentEvmAddress]),
    ...Object.entries(textRecords).map(([key, value]) => call("setText", [dnsNameHex, key, value])),
    call("setData", [dnsNameHex, PAYMENT_PREFERENCE_DATA_KEY, ensip31DataHex]),
  ];
  const recordCalls: Record<string, Hex> = {
    ...Object.fromEntries(Object.entries(textRecords).map(([key, value]) => [key, call("setText", [dnsNameHex, key, value])])),
    [PAYMENT_PREFERENCE_DATA_KEY]: call("setData", [dnsNameHex, PAYMENT_PREFERENCE_DATA_KEY, ensip31DataHex]),
  };
  return { ensip25Key, textRecords, ensip31DataHex, dnsNameHex, resolverCalls, recordCalls };
}

export type ResolvedEnsIdentity = {
  ensName: string;
  resolved: boolean;
  resolverAddress: Hex | null;
  ethAddress: Hex | null;
  ensip25Key: string | null;
  ensip25Verified: boolean;
  textRecords: Record<string, string | null>;
  ensip31Raw: Hex | null;
  ensip31Decoded: DecodedErc7930[];
  eacDelegatedToAgent: boolean | null;
  explorerUrl: string;
  appUrl: string;
};

const TEXT_KEYS = ["agent-context", "agent-endpoint[a2a]", "agent-endpoint[ucp]", "agent-endpoint[web]"] as const;

export async function resolveVouchEnsIdentity(input: {
  rpcUrl: string;
  ensName: string;
  erc8004AgentId?: string;
  agentEvmAddress?: Hex;
}): Promise<ResolvedEnsIdentity> {
  const name = normalize(input.ensName);
  const client = createPublicClient({ chain: sepolia, transport: http(input.rpcUrl) });
  const ensip25Key = input.erc8004AgentId
    ? encodeEnsip25Key({
        chainId: HEDERA_TESTNET_CHAIN_ID,
        registry: HEDERA_TESTNET_ERC8004_REGISTRY,
        agentId: input.erc8004AgentId,
      })
    : null;

  const [resolverAddress, ethAddress] = await Promise.all([
    client.getEnsResolver({ name }).catch(() => null),
    client.getEnsAddress({ name }).catch(() => null),
  ]);
  const keys = ensip25Key ? [ensip25Key, ...TEXT_KEYS] : [...TEXT_KEYS];
  const values = await Promise.all(keys.map((key) => client.getEnsText({ name, key }).catch(() => null)));
  const textRecords = Object.fromEntries(keys.map((key, index) => [key, values[index] ?? null]));

  const ensip31Raw = resolverAddress
    ? await readPaymentPreference(client, resolverAddress, name).catch(() => null)
    : null;
  const eacDelegatedToAgent =
    resolverAddress && input.agentEvmAddress
      ? await client
          .readContract({
            address: resolverAddress,
            abi: PERMISSIONED_RESOLVER_ABI,
            functionName: "hasRoles",
            args: [0n, AGENT_DELEGATED_ROLES, input.agentEvmAddress],
          })
          .catch(() => null)
      : null;

  return {
    ensName: name,
    resolved: resolverAddress !== null && ethAddress !== null,
    resolverAddress,
    ethAddress,
    ensip25Key,
    ensip25Verified: ensip25Key !== null && textRecords[ensip25Key] === "1",
    textRecords,
    ensip31Raw,
    ensip31Decoded: ensip31Raw ? decodeEnsip31Preference(ensip31Raw) : [],
    eacDelegatedToAgent,
    explorerUrl: `https://sepolia.explorer.ens.domains/name/${name}`,
    appUrl: `https://sepolia.app.ens.domains/${name}`,
  };
}

async function readPaymentPreference(
  client: ReturnType<typeof createPublicClient>,
  resolverAddress: Hex,
  name: string,
): Promise<Hex> {
  const inner = encodeFunctionData({
    abi: PERMISSIONED_RESOLVER_ABI,
    functionName: "data",
    args: [namehash(name), PAYMENT_PREFERENCE_DATA_KEY],
  });
  const returned = await client.readContract({
    address: resolverAddress,
    abi: PERMISSIONED_RESOLVER_ABI,
    functionName: "resolve",
    args: [dnsEncodeName(name), inner],
  });
  return decodeFunctionResult({ abi: PERMISSIONED_RESOLVER_ABI, functionName: "data", data: returned });
}
