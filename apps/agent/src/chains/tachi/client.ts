import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32m } from "@scure/base";
import {
  type TachiClient,
  buildCallTx,
  buildDeployTx,
  evmAddressFromPubKey,
  evmTxHash,
  maxGasFeeSats,
  signEVMTx,
} from "@tachibtc/tachi-sdk-ts";
import { setTimeout as sleep } from "node:timers/promises";
import { type Hex, decodeErrorResult, decodeEventLog } from "viem";
import { BILLING_ABI } from "./abi.js";

export const TACHI_SIGNET_CHAIN_ID = 1413695561;
export const TACHI_EXPLORER_BASE = "https://signet.tachibtcscan.com";
export const tachiTxUrl = (hash: string): string => `${TACHI_EXPLORER_BASE}/tx/${hash.replace(/^0x/, "")}`;
export const tachiAddressUrl = (address: string): string => `${TACHI_EXPLORER_BASE}/address/${address}`;

const GAS_HEADROOM_NUM = 125n;
const GAS_HEADROOM_DEN = 100n;
const MAX_GAS = 950_000n;
const GAS_PRICE = 1n;
const RECEIPT_ATTEMPTS = 60;
const RECEIPT_INTERVAL_MS = 1000;
const SIGNET_HRP = "tb";
const TAPROOT_VERSION = 1;

export type TachiWallet = {
  pubKey: string;
  signetAddress: string;
  evmAddress: string;
  sign: (sigHash: Uint8Array) => Uint8Array;
};

export type TachiOutput = { owner: string; amount: bigint };
export type TachiReceipt = Awaited<ReturnType<TachiClient["getEvmReceipt"]>>;
export type TachiSimulation = Awaited<ReturnType<TachiClient["evmCall"]>>;
export type TachiSendResult = { txHash: string; receipt: TachiReceipt };

export function createTachiWallet(privateKeyHex: string): TachiWallet {
  const privateKey = Buffer.from(privateKeyHex.replace(/^0x/, ""), "hex");
  const pubKey = Buffer.from(schnorr.getPublicKey(privateKey)).toString("hex");
  return {
    pubKey,
    signetAddress: bech32m.encode(SIGNET_HRP, [TAPROOT_VERSION, ...bech32m.toWords(Buffer.from(pubKey, "hex"))]),
    evmAddress: evmAddressFromPubKey(pubKey),
    sign: (sigHash) => schnorr.sign(sigHash, privateKey),
  };
}

export function describeRevert(returnData: string | undefined): string {
  if (!returnData || returnData === "0x") return "reverted without a reason";
  try {
    const decoded = decodeErrorResult({ abi: BILLING_ABI, data: returnData as Hex });
    const args = decoded.args?.map(String).join(", ") ?? "";
    return `${decoded.errorName}(${args})`;
  } catch {
    return `reverted with ${returnData}`;
  }
}

export async function spendable(client: TachiClient, pubKey: string): Promise<{ ids: string[]; total: bigint }> {
  const { vtxos } = await client.getAddressVtxos(pubKey);
  const coins = vtxos.filter((vtxo) => !vtxo.spent && !vtxo.locked);
  return { ids: coins.map((coin) => coin.id), total: coins.reduce((sum, coin) => sum + BigInt(coin.amount), 0n) };
}

export async function waitForEvmReceipt(client: TachiClient, hash: string): Promise<TachiReceipt> {
  for (let attempt = 0; attempt < RECEIPT_ATTEMPTS; attempt++) {
    const receipt = await client.getEvmReceipt(hash).catch(() => null);
    if (receipt) return receipt;
    await sleep(RECEIPT_INTERVAL_MS);
  }
  throw new Error(`no Tachi receipt for ${hash} after ${RECEIPT_ATTEMPTS}s`);
}

export function simulateTachiCall(client: TachiClient, from: string, to: string | undefined, data: string): Promise<TachiSimulation> {
  return client.evmCall({ from, to, data });
}

type Submission = {
  simulation: TachiSimulation;
  build: (params: { inputs: string[]; outputs: TachiOutput[]; nonce: bigint; gasLimit: bigint }) => ReturnType<typeof buildCallTx>;
};

async function submit(client: TachiClient, wallet: TachiWallet, extraOutputs: TachiOutput[], job: Submission): Promise<TachiSendResult> {
  if (job.simulation.status !== 1) throw new Error(`simulation failed: ${describeRevert(job.simulation.return_data)} ${job.simulation.error ?? ""}`.trim());
  const padded = (BigInt(job.simulation.gas_used) * GAS_HEADROOM_NUM + GAS_HEADROOM_DEN - 1n) / GAS_HEADROOM_DEN;
  const gasLimit = padded > MAX_GAS ? MAX_GAS : padded;
  const coins = await spendable(client, wallet.pubKey);
  const extra = extraOutputs.reduce((sum, output) => sum + output.amount, 0n);
  const change = coins.total - maxGasFeeSats({ gasLimit, gasPrice: GAS_PRICE }) - extra;
  if (coins.ids.length === 0 || change <= 0n) throw new Error(`insufficient Signet balance for gas at ${wallet.signetAddress}`);
  const nonce = await client.getEvmNonce(wallet.pubKey);
  const outputs = [{ owner: wallet.pubKey, amount: change }, ...extraOutputs];
  const tx = await signEVMTx(job.build({ inputs: coins.ids, outputs, nonce, gasLimit }), wallet.sign);
  const sent = (await client.sendEvmTx(tx)) as { result: { code: number; log: string } };
  if (sent.result.code !== 0) throw new Error(`Tachi rejected the transaction: ${sent.result.log}`);
  const txHash = await evmTxHash(tx);
  const receipt = await waitForEvmReceipt(client, txHash);
  if (receipt.status !== 1) throw new Error(`transaction ${txHash} failed: ${describeRevert(receipt.return_data)} ${receipt.error ?? ""}`.trim());
  return { txHash, receipt };
}

export async function sendTachiDeploy(
  client: TachiClient,
  wallet: TachiWallet,
  initCode: string,
  extraOutputs: TachiOutput[] = [],
): Promise<TachiSendResult & { contractAddress: string }> {
  const simulation = await client.evmCall({ from: wallet.evmAddress, data: initCode });
  const result = await submit(client, wallet, extraOutputs, {
    simulation,
    build: (params) => buildDeployTx({ ...params, pubKey: wallet.pubKey, gasPrice: GAS_PRICE, initCode }),
  });
  const contractAddress = result.receipt.contract_address;
  if (!contractAddress) throw new Error(`deploy ${result.txHash} returned no contract address`);
  return { ...result, contractAddress };
}

export async function sendTachiCall(
  client: TachiClient,
  wallet: TachiWallet,
  to: string,
  data: string,
  extraOutputs: TachiOutput[] = [],
): Promise<TachiSendResult> {
  const simulation = await simulateTachiCall(client, wallet.evmAddress, to, data);
  return submit(client, wallet, extraOutputs, {
    simulation,
    build: (params) => buildCallTx({ ...params, pubKey: wallet.pubKey, gasPrice: GAS_PRICE, to, data }),
  });
}

export type VerifiedPayment = { buyer: string; amount: bigint; receiptHash: string; daySpent: bigint; dailyCap: bigint };

export async function verifyCallPaidOnTachi(
  client: Pick<TachiClient, "getEvmReceipt">,
  input: { txHash: string; billingAddress: string; expectedChallengeId: string; minAmountAtomic: bigint },
): Promise<VerifiedPayment> {
  const receipt = await client.getEvmReceipt(input.txHash);
  if (receipt.status !== 1) throw new Error("the Tachi transaction failed");
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== input.billingAddress.toLowerCase()) continue;
    const event = decodeEventLog({ abi: BILLING_ABI, data: log.data as Hex, topics: log.topics as [Hex, ...Hex[]] });
    if (event.eventName !== "CallPaid") continue;
    const { challengeId, buyer, amount, receiptHash, daySpent, dailyCap } = event.args;
    if (challengeId.toLowerCase() !== input.expectedChallengeId.toLowerCase()) continue;
    if (amount < input.minAmountAtomic) throw new Error(`paid ${amount} but the price is ${input.minAmountAtomic}`);
    return { buyer, amount, receiptHash, daySpent, dailyCap };
  }
  throw new Error("no matching CallPaid event for this challenge");
}
