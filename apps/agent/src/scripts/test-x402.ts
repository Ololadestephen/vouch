import { runX402Flow } from "../chains/hedera/x402-flow.js";
import { loadConfig } from "../config.js";

try {
  const result = await runX402Flow(loadConfig(), (condition, message) => {
    if (!condition) throw new Error(message);
    console.log(`ok: ${message}`);
  });
  console.log(`\nSettled: ${result.transactionId}`);
  console.log(result.hashScanUrl);
  console.log(`Buyer USDC atomic: ${result.buyerBalanceBefore} -> ${result.buyerBalanceAfter}`);
  console.log(`Agent USDC atomic: ${result.agentBalanceAfter}`);
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
