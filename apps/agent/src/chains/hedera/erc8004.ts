import { type Hex, createPublicClient, createWalletClient, defineChain, http, parseAbi, parseEventLogs } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { HEDERA_TESTNET_CHAIN_ID, HEDERA_TESTNET_ERC8004_REGISTRY } from "../../identity/erc7930.js";

export const ERC8004_ABI = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
]);

export type Erc8004Registration = {
  agentId: string;
  owner: string;
  tokenUri: string;
  txHash: Hex | null;
  minted: boolean;
  updateTxHash: Hex | null;
};

export function hederaTestnetChain(rpcUrl: string) {
  return defineChain({
    id: Number(HEDERA_TESTNET_CHAIN_ID),
    name: "Hedera Testnet",
    nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 },
    rpcUrls: { default: { http: [rpcUrl] } },
  });
}

export async function registerOrVerifyAgentIdentity(input: {
  rpcUrl: string;
  agentPrivateKey: string;
  agentUri: string;
  existingAgentId?: string;
}): Promise<Erc8004Registration> {
  const chain = hederaTestnetChain(input.rpcUrl);
  const account = privateKeyToAccount(input.agentPrivateKey.startsWith("0x") ? (input.agentPrivateKey as Hex) : `0x${input.agentPrivateKey}`);
  const publicClient = createPublicClient({ chain, transport: http(input.rpcUrl) });
  const registry = { address: HEDERA_TESTNET_ERC8004_REGISTRY, abi: ERC8004_ABI } as const;

  let agentId = input.existingAgentId;
  let txHash: Hex | null = null;
  if (agentId === undefined) {
    const wallet = createWalletClient({ account, chain, transport: http(input.rpcUrl) });
    txHash = await wallet.writeContract({ ...registry, functionName: "register", args: [input.agentUri] });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
    if (receipt.status !== "success") throw new Error(`register transaction ${txHash} reverted`);
    const registered = parseEventLogs({ abi: ERC8004_ABI, logs: receipt.logs, eventName: "Registered" })[0];
    const transfer = parseEventLogs({ abi: ERC8004_ABI, logs: receipt.logs, eventName: "Transfer" })[0];
    const minted = registered?.args.agentId ?? transfer?.args.tokenId;
    if (minted === undefined) throw new Error(`no Registered or Transfer event in ${txHash}`);
    agentId = minted.toString();
  }

  const read = () =>
    Promise.all([
      publicClient.readContract({ ...registry, functionName: "ownerOf", args: [BigInt(agentId)] }),
      publicClient.readContract({ ...registry, functionName: "tokenURI", args: [BigInt(agentId)] }),
    ]);
  let [owner, tokenUri] = await read();
  if (owner.toLowerCase() !== account.address.toLowerCase()) {
    throw new Error(`agent ${agentId} is owned by ${owner}, not ${account.address}`);
  }

  let updateTxHash: Hex | null = null;
  if (tokenUri !== input.agentUri) {
    const wallet = createWalletClient({ account, chain, transport: http(input.rpcUrl) });
    updateTxHash = await wallet.writeContract({ ...registry, functionName: "setAgentURI", args: [BigInt(agentId), input.agentUri] });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: updateTxHash });
    if (receipt.status !== "success") throw new Error(`setAgentURI transaction ${updateTxHash} reverted`);
    [owner, tokenUri] = await read();
  }
  if (tokenUri !== input.agentUri) throw new Error(`agent ${agentId} tokenURI is ${tokenUri}, expected ${input.agentUri}`);
  return { agentId, owner, tokenUri, txHash, minted: txHash !== null, updateTxHash };
}
