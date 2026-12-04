import { schnorr } from "@noble/curves/secp256k1.js";
import { bech32m } from "@scure/base";
import { evmAddressFromPubKey } from "@tachibtc/tachi-sdk-ts";
import { randomBytes } from "node:crypto";
import { ENV_PATH } from "../config.js";
import { readEnvFile, updateEnvFile } from "./env-file.js";

const FORCED_SEPARATE = ["AGENT_PRIVATE_KEY", "BUYER_PRIVATE_KEY", "ENS_OWNER_PRIVATE_KEY"];
const SIGNET_HRP = "tb";
const TAPROOT_VERSION = 1;

function generateKeyPair() {
  const privateKey = randomBytes(32).toString("hex");
  const pubKey = Buffer.from(schnorr.getPublicKey(Buffer.from(privateKey, "hex"))).toString("hex");
  const signetAddress = bech32m.encode(SIGNET_HRP, [TAPROOT_VERSION, ...bech32m.toWords(Buffer.from(pubKey, "hex"))]);
  return { privateKey, pubKey, signetAddress, evmAddress: evmAddressFromPubKey(pubKey) };
}

function entriesFor(role: "AGENT" | "BUYER", keys: ReturnType<typeof generateKeyPair>): Record<string, string> {
  return {
    [`TACHI_${role}_PRIVATE_KEY`]: keys.privateKey,
    [`TACHI_${role}_PUBKEY`]: keys.pubKey,
    [`TACHI_${role}_SIGNET_ADDRESS`]: keys.signetAddress,
    [`TACHI_${role}_EVM_ADDRESS`]: keys.evmAddress,
  };
}

const existing = readEnvFile(ENV_PATH);
const present = existing.TACHI_AGENT_PRIVATE_KEY && existing.TACHI_BUYER_PRIVATE_KEY;

if (present && !process.argv.includes("--force")) {
  console.log("Tachi keys already in .env (kept). Use --force to regenerate.");
} else {
  const agent = generateKeyPair();
  const buyer = generateKeyPair();
  const reused = FORCED_SEPARATE.map((name) => existing[name]?.replace(/^0x/, "").toLowerCase()).filter(Boolean);
  const collides = agent.privateKey === buyer.privateKey || [agent.privateKey, buyer.privateKey].some((key) => reused.includes(key));
  if (collides) {
    throw new Error("Generated Tachi key collides with another key; rerun");
  }
  updateEnvFile(ENV_PATH, { ...entriesFor("AGENT", agent), ...entriesFor("BUYER", buyer) });
}

const current = readEnvFile(ENV_PATH);
for (const role of ["AGENT", "BUYER"] as const) {
  console.log(`${role} Signet address: ${current[`TACHI_${role}_SIGNET_ADDRESS`]}`);
  console.log(`${role} x-only pubkey:  ${current[`TACHI_${role}_PUBKEY`]}`);
  console.log(`${role} EVM address:    ${current[`TACHI_${role}_EVM_ADDRESS`]}`);
}
console.log("Fund both Signet addresses from the Tachi Signet faucet.");
