import { expect, it } from "vitest";
import { loadConfig } from "../../config.js";
import { runX402Flow } from "./x402-flow.js";

it("settles a real x402 USDC payment on Hedera testnet through Blocky402", async () => {
  const result = await runX402Flow(loadConfig(), (condition, message) => {
    expect(condition, message).toBe(true);
  });
  expect(result.transactionId).toMatch(/^\d+\.\d+\.\d+@\d+\.\d+$/);
}, 120_000);
