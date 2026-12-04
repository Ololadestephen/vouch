import { PrivateKey } from "@hiero-ledger/sdk";
import { ENV_PATH } from "../config.js";
import { readEnvFile, updateEnvFile } from "./env-file.js";

const DEFAULTS: Record<string, string> = {
  PORT: "4021",
  PUBLIC_BASE_URL: "http://localhost:4021",
  HEDERA_NETWORK: "hedera:testnet",
  HEDERA_MIRROR_URL: "https://testnet.mirrornode.hedera.com",
  BLOCKY402_URL: "https://api.testnet.blocky402.com",
  USDC_TOKEN_ID: "0.0.429274",
  PRICE_USDC_ATOMIC: "1000",
};

const FAUCET_URL = "https://portal.hedera.com/faucet";

function generate(role: "AGENT" | "BUYER", existing: Record<string, string>, force: boolean) {
  const privateKeyName = `${role}_PRIVATE_KEY`;
  const addressName = `${role}_EVM_ADDRESS`;
  if (!force && existing[privateKeyName] && existing[addressName]) {
    return { updates: {}, address: existing[addressName], created: false };
  }
  const key = PrivateKey.generateECDSA();
  const address = `0x${key.publicKey.toEvmAddress()}`;
  return {
    updates: { [privateKeyName]: key.toStringRaw(), [addressName]: address },
    address,
    created: true,
  };
}

const force = process.argv.includes("--force");
const existing = readEnvFile(ENV_PATH);
const agent = generate("AGENT", existing, force);
const buyer = generate("BUYER", existing, force);
const defaults = Object.fromEntries(Object.entries(DEFAULTS).filter(([name]) => !existing[name]));

updateEnvFile(ENV_PATH, { ...defaults, ...agent.updates, ...buyer.updates });

console.log(`Agent EVM address: ${agent.address} (${agent.created ? "generated" : "kept from .env"})`);
console.log(`Buyer EVM address: ${buyer.address} (${buyer.created ? "generated" : "kept from .env"})`);
console.log(`\nFund both addresses with Hedera testnet HBAR at ${FAUCET_URL}, then run: pnpm bootstrap:hedera`);
