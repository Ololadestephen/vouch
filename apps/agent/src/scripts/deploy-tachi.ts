import { TachiClient } from "@tachibtc/tachi-sdk-ts";
import { readFileSync } from "node:fs";
import { type Hex, concat, encodeAbiParameters, encodeFunctionData } from "viem";
import { TOKEN_ABI } from "../chains/tachi/abi.js";
import {
  createTachiWallet,
  sendTachiCall,
  sendTachiDeploy,
  spendable,
  tachiAddressUrl,
  tachiTxUrl,
} from "../chains/tachi/client.js";
import { ENV_PATH, loadConfig } from "../config.js";
import { updateEnvFile } from "./env-file.js";
import { parseJson } from "../util/json.js";

const BUYER_GAS_SATS = 15_000n;
const BUYER_MINT_ATOMIC = 1_000_000n;

function artifact(name: string): Hex {
  const path = new URL(`../../../../contracts/tachi/out/${name}.sol/${name}.json`, import.meta.url);
  const parsed = parseJson(readFileSync(path, "utf8")) as { bytecode: { object: string } };
  return parsed.bytecode.object as Hex;
}

const config = loadConfig();
if (!config.tachiAgentPrivateKey || !config.tachiBuyerPubkey || !config.tachiBuyerEvmAddress) {
  throw new Error("Run `pnpm tachi:keygen` first");
}
const client = new TachiClient({ baseUrl: config.tachiRpcUrl });
const agent = createTachiWallet(config.tachiAgentPrivateKey);
const buyerCoins = await spendable(client, config.tachiBuyerPubkey);
const extraOutputs = buyerCoins.ids.length === 0 ? [{ owner: config.tachiBuyerPubkey, amount: BUYER_GAS_SATS }] : [];

const token = await sendTachiDeploy(client, agent, artifact("VouchTestUSD"), extraOutputs);
console.log(`tUSDC deployed at ${token.contractAddress}: ${tachiTxUrl(token.txHash)}`);

const billingArgs = encodeAbiParameters([{ type: "address" }, { type: "address" }], [token.contractAddress as Hex, agent.evmAddress as Hex]);
const billing = await sendTachiDeploy(client, agent, concat([artifact("VouchBilling"), billingArgs]));
console.log(`VouchBilling deployed at ${billing.contractAddress}: ${tachiTxUrl(billing.txHash)}`);

const mint = await sendTachiCall(
  client,
  agent,
  token.contractAddress,
  encodeFunctionData({ abi: TOKEN_ABI, functionName: "mint", args: [config.tachiBuyerEvmAddress as Hex, BUYER_MINT_ATOMIC] }),
);
console.log(`Minted ${BUYER_MINT_ATOMIC} atomic tUSDC to the buyer: ${tachiTxUrl(mint.txHash)}`);

updateEnvFile(ENV_PATH, { TACHI_TOKEN_ADDRESS: token.contractAddress, TACHI_BILLING_ADDRESS: billing.contractAddress });
console.log(`Token: ${tachiAddressUrl(token.contractAddress)}`);
console.log(`Billing: ${tachiAddressUrl(billing.contractAddress)}`);
