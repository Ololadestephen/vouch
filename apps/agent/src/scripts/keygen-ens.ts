import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { ENV_PATH } from "../config.js";
import { readEnvFile, updateEnvFile } from "./env-file.js";

const force = process.argv.includes("--force");
const existing = readEnvFile(ENV_PATH);

if (!force && existing.ENS_OWNER_PRIVATE_KEY && existing.ENS_OWNER_ADDRESS) {
  console.log(`ENS owner address: ${existing.ENS_OWNER_ADDRESS} (kept from .env)`);
} else {
  const key = generatePrivateKey();
  const { address } = privateKeyToAccount(key);
  updateEnvFile(ENV_PATH, { ENS_OWNER_PRIVATE_KEY: key, ENS_OWNER_ADDRESS: address });
  console.log(`ENS owner address: ${address} (generated)`);
}
console.log("Fund this address with Sepolia ETH, then continue with the ENS setup.");
