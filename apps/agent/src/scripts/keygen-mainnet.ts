import { PrivateKey } from "@hiero-ledger/sdk";
import { ENV_PATH } from "../config.js";
import { readEnvFile, updateEnvFile } from "./env-file.js";

const DEFAULTS: Record<string, string> = {
  MAINNET_MIRROR_URL: "https://mainnet.mirrornode.hedera.com",
  MAINNET_BLOCKY402_URL: "https://api.blocky402.com",
  MAINNET_USDC_TOKEN_ID: "0.0.456858",
};

const OTHER_KEYS = [
  "AGENT_PRIVATE_KEY",
  "BUYER_PRIVATE_KEY",
  "ENS_OWNER_PRIVATE_KEY",
  "TACHI_AGENT_PRIVATE_KEY",
  "TACHI_BUYER_PRIVATE_KEY",
];

const normalize = (value: string | undefined): string | undefined => value?.replace(/^0x/, "").toLowerCase();

function generate(role: "AGENT" | "BUYER", existing: Record<string, string>, force: boolean, taken: Set<string>) {
  const privateKeyName = `MAINNET_${role}_PRIVATE_KEY`;
  const addressName = `MAINNET_${role}_EVM_ADDRESS`;
  if (!force && existing[privateKeyName] && existing[addressName]) {
    return { updates: {}, address: existing[addressName], created: false };
  }
  let key = PrivateKey.generateECDSA();
  while (taken.has(key.toStringRaw().toLowerCase())) key = PrivateKey.generateECDSA();
  taken.add(key.toStringRaw().toLowerCase());
  const address = `0x${key.publicKey.toEvmAddress()}`;
  return { updates: { [privateKeyName]: key.toStringRaw(), [addressName]: address }, address, created: true };
}

const force = process.argv.includes("--force");
const existing = readEnvFile(ENV_PATH);
const taken = new Set(OTHER_KEYS.map((name) => normalize(existing[name])).filter((value): value is string => Boolean(value)));
const agent = generate("AGENT", existing, force, taken);
const buyer = generate("BUYER", existing, force, taken);
const defaults = Object.fromEntries(Object.entries(DEFAULTS).filter(([name]) => !existing[name]));

updateEnvFile(ENV_PATH, { ...defaults, ...agent.updates, ...buyer.updates });

console.log(`Mainnet agent EVM address: ${agent.address} (${agent.created ? "generated" : "kept from .env"})`);
console.log(`Mainnet buyer EVM address: ${buyer.address} (${buyer.created ? "generated" : "kept from .env"})`);
console.log("\nStep 1: send a small amount of HBAR to both addresses; the first transfer creates each 0.0.x account.");
console.log("Step 2: share the 0.0.x ids; the agent and buyer then associate mainnet USDC 0.0.456858, and the buyer is funded with mainnet USDC.");
