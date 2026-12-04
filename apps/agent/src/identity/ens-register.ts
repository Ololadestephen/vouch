import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import {
  type Hex,
  type PublicClient,
  type WalletClient,
  encodeAbiParameters,
  encodeFunctionData,
  keccak256,
  parseAbi,
  parseEventLogs,
  stringToHex,
  toHex,
  zeroAddress,
  zeroHash,
} from "viem";
import {
  AGENT_DELEGATED_ROLES,
  OWNER_ALL_RESOLVER_ROLES,
  PERMISSIONED_RESOLVER_ABI,
  SEPOLIA_ETH_REGISTRAR,
  SEPOLIA_MOCK_USDC,
  SEPOLIA_PERMISSIONED_RESOLVER_IMPL,
  SEPOLIA_VERIFIABLE_FACTORY,
} from "./ens.js";

const ONE_YEAR_SECONDS = 31_536_000n;
const PRICE_BUFFER_PERCENT = 110n;
const COMMIT_WAIT_PADDING_S = 5;
const RESOLVER_VERSION = 0n;

const REGISTRAR_ABI = parseAbi([
  "function isAvailable(string label) view returns (bool)",
  "function getRegisterPrice(string label, uint64 duration, address paymentToken) view returns (uint256 base, uint256 premium)",
  "function makeCommitment(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, bytes32 referrer) view returns (bytes32)",
  "function commit(bytes32 commitment)",
  "function MIN_COMMITMENT_AGE() view returns (uint64)",
  "function register(string label, address owner, bytes32 secret, address subregistry, address resolver, uint64 duration, address paymentToken, bytes32 referrer) returns (uint256 tokenId)",
]);
const FACTORY_ABI = parseAbi([
  "function deployProxy(address implementation, uint256 salt, bytes data) returns (address proxy)",
  "event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)",
]);
const ERC20_ABI = parseAbi([
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
]);

export type EnsClients = { publicClient: PublicClient; wallet: WalletClient & { account: NonNullable<WalletClient["account"]> } };

export async function isLabelAvailable(client: PublicClient, label: string): Promise<boolean> {
  return client.readContract({ address: SEPOLIA_ETH_REGISTRAR, abi: REGISTRAR_ABI, functionName: "isAvailable", args: [label] });
}

async function send(clients: EnsClients, call: { address: Hex; abi: unknown; functionName: string; args: readonly unknown[] }): Promise<Hex> {
  const hash = await clients.wallet.writeContract({ ...call, chain: clients.wallet.chain, account: clients.wallet.account } as never);
  const receipt = await clients.publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`transaction ${hash} reverted`);
  return hash;
}

export async function deployVouchResolver(
  clients: EnsClients,
  input: { agentAddress: Hex; resolverCalls: Hex[] },
): Promise<{ resolverAddress: Hex; txHash: Hex }> {
  const owner = clients.wallet.account.address;
  const salt = BigInt(
    keccak256(
      encodeAbiParameters(
        [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }],
        [keccak256(stringToHex("OwnedResolver")), owner, RESOLVER_VERSION],
      ),
    ),
  );
  const initData = encodeFunctionData({
    abi: PERMISSIONED_RESOLVER_ABI,
    functionName: "initialize",
    args: [
      [
        { account: owner, roleBitmap: OWNER_ALL_RESOLVER_ROLES },
        { account: input.agentAddress, roleBitmap: AGENT_DELEGATED_ROLES },
      ],
      input.resolverCalls,
    ],
  });
  const txHash = await send(clients, {
    address: SEPOLIA_VERIFIABLE_FACTORY,
    abi: FACTORY_ABI,
    functionName: "deployProxy",
    args: [SEPOLIA_PERMISSIONED_RESOLVER_IMPL, salt, initData],
  });
  const receipt = await clients.publicClient.getTransactionReceipt({ hash: txHash });
  const deployed = parseEventLogs({ abi: FACTORY_ABI, eventName: "ProxyDeployed", logs: receipt.logs })[0];
  if (!deployed) throw new Error(`no ProxyDeployed event in ${txHash}`);
  return { resolverAddress: deployed.args.proxyAddress, txHash };
}

export async function registerLabel(
  clients: EnsClients,
  input: { label: string; resolverAddress: Hex },
): Promise<Hex[]> {
  const { publicClient } = clients;
  const owner = clients.wallet.account.address;
  const [base, premium] = await publicClient.readContract({
    address: SEPOLIA_ETH_REGISTRAR,
    abi: REGISTRAR_ABI,
    functionName: "getRegisterPrice",
    args: [input.label, ONE_YEAR_SECONDS, SEPOLIA_MOCK_USDC],
  });
  const budget = ((base + premium) * PRICE_BUFFER_PERCENT) / 100n;
  const hashes: Hex[] = [];
  hashes.push(await send(clients, { address: SEPOLIA_MOCK_USDC, abi: ERC20_ABI, functionName: "mint", args: [owner, budget] }));
  hashes.push(await send(clients, { address: SEPOLIA_MOCK_USDC, abi: ERC20_ABI, functionName: "approve", args: [SEPOLIA_ETH_REGISTRAR, budget] }));

  const secret = keccak256(toHex(randomUUID()));
  const commitArgs = [input.label, owner, secret, zeroAddress, input.resolverAddress, ONE_YEAR_SECONDS, zeroHash] as const;
  const commitment = await publicClient.readContract({
    address: SEPOLIA_ETH_REGISTRAR,
    abi: REGISTRAR_ABI,
    functionName: "makeCommitment",
    args: commitArgs,
  });
  hashes.push(await send(clients, { address: SEPOLIA_ETH_REGISTRAR, abi: REGISTRAR_ABI, functionName: "commit", args: [commitment] }));
  const minAge = await publicClient.readContract({ address: SEPOLIA_ETH_REGISTRAR, abi: REGISTRAR_ABI, functionName: "MIN_COMMITMENT_AGE" });
  await setTimeout((Number(minAge) + COMMIT_WAIT_PADDING_S) * 1000);
  hashes.push(
    await send(clients, {
      address: SEPOLIA_ETH_REGISTRAR,
      abi: REGISTRAR_ABI,
      functionName: "register",
      args: [input.label, owner, secret, zeroAddress, input.resolverAddress, ONE_YEAR_SECONDS, SEPOLIA_MOCK_USDC, zeroHash],
    }),
  );
  return hashes;
}

export async function refreshRecords(
  clients: EnsClients,
  input: { resolverAddress: Hex; agentAddress: Hex; resolverCalls: Hex[] },
): Promise<Hex[]> {
  const hashes: Hex[] = [
    await send(clients, { address: input.resolverAddress, abi: PERMISSIONED_RESOLVER_ABI, functionName: "multicall", args: [input.resolverCalls] }),
  ];
  const delegated = await clients.publicClient.readContract({
    address: input.resolverAddress,
    abi: PERMISSIONED_RESOLVER_ABI,
    functionName: "hasRoles",
    args: [0n, AGENT_DELEGATED_ROLES, input.agentAddress],
  });
  if (!delegated) {
    hashes.push(
      await send(clients, {
        address: input.resolverAddress,
        abi: PERMISSIONED_RESOLVER_ABI,
        functionName: "grantRootRoles",
        args: [AGENT_DELEGATED_ROLES, input.agentAddress],
      }),
    );
  }
  return hashes;
}
