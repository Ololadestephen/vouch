export const SDK_SNIPPET = `import { createVouchClient } from "@ololadestephen/vouch-client";
const vouch = createVouchClient({ accountId: process.env.HEDERA_ACCOUNT_ID!, privateKey: process.env.HEDERA_PRIVATE_KEY!, network: "hedera:testnet" }); // or "hedera:mainnet"
const quote = await vouch.price("HBAR-USDC"); // 402 -> Hedera USDC settlement -> signed HCS-anchored answer`;
