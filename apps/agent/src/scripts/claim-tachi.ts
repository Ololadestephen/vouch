import { schnorr } from "@noble/curves/secp256k1.js";
import { TachiClient } from "@tachibtc/tachi-sdk-ts";
import {
  broadcastTachiTx,
  buildTachiTxDeposit,
  getAccountNonce,
  signTachiTx,
  vtxoIdFromDeposit,
  waitForVtxoCommit,
} from "@tachibtc/taurus-vault-core";
import { loadConfig } from "../config.js";

const MEMPOOL_API = "https://mempool.space/signet/api";
const DEPOSIT_FEE_SATS = 1n;

type Utxo = { txid: string; vout: number; value: number; status: { confirmed: boolean } };

function signerFor(privateKeyHex: string, pubKeyHex: string) {
  const privateKey = Buffer.from(privateKeyHex, "hex");
  return {
    publicKey: Buffer.from(pubKeyHex, "hex"),
    sign: () => {
      throw new Error("ECDSA signing is not supported for Taproot keys");
    },
    signSchnorr: (hash: Buffer) => Buffer.from(schnorr.sign(hash, privateKey)),
  };
}

async function claimFor(label: string, address: string | undefined, pubKey: string | undefined, privateKey: string | undefined, rpcUrl: string) {
  if (!address || !pubKey || !privateKey) {
    console.log(`${label}: no Tachi key configured, run \`pnpm tachi:keygen\``);
    return;
  }
  const client = new TachiClient({ baseUrl: rpcUrl });
  const vtxos = await client.getAddressVtxos(pubKey);
  console.log(`${label} ${address}: ${vtxos.count} Tachi VTXO(s)`);
  const utxos = (await (await fetch(`${MEMPOOL_API}/address/${address}/utxo`)).json()) as Utxo[];
  console.log(`${label}: ${utxos.length} L1 Signet UTXO(s) on mempool.space`);
  for (const utxo of utxos.filter((item) => item.status.confirmed)) {
    const response = await fetch(`${rpcUrl}/tachi_depositStatus?txid=${utxo.txid}&vout=${utxo.vout}`);
    const status = (await response.json()) as Record<string, unknown>;
    console.log(`${label}: ${utxo.txid}:${utxo.vout} (${utxo.value} sats) depositStatus ${JSON.stringify(status)}`);
    if (status.claimed !== false) continue;
    const nonce = await getAccountNonce(Buffer.from(pubKey, "hex"), { baseUrl: rpcUrl });
    const draft = buildTachiTxDeposit({ userXOnly: Buffer.from(pubKey, "hex"), amountSats: BigInt(utxo.value), nonce, feeSats: DEPOSIT_FEE_SATS });
    const signed = await signTachiTx(draft, signerFor(privateKey, pubKey) as never);
    const result = await broadcastTachiTx(signed, { url: `${rpcUrl}/tachi_txBroadcastSync` });
    await waitForVtxoCommit(vtxoIdFromDeposit(signed), { baseUrl: rpcUrl });
    console.log(`${label}: claimed ${utxo.value} sats, Tachi tx ${result.tendermintTxHash}`);
  }
}

const config = loadConfig();
await claimFor("AGENT", config.tachiAgentSignetAddress, config.tachiAgentPubkey, config.tachiAgentPrivateKey, config.tachiRpcUrl);
await claimFor("BUYER", config.tachiBuyerSignetAddress, config.tachiBuyerPubkey, config.tachiBuyerPrivateKey, config.tachiRpcUrl);
