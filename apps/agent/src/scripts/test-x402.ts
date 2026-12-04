import { runX402Flow } from "../chains/hedera/x402-flow.js";
import { loadConfig } from "../config.js";

try {
  const { answer, ...result } = await runX402Flow(loadConfig(), (condition, message) => {
    if (!condition) throw new Error(message);
    console.log(`ok: ${message}`);
  });
  console.log(`\nSettled: ${result.transactionId}`);
  console.log(result.hashScanUrl);
  console.log(`Buyer USDC atomic: ${result.buyerBalanceBefore} -> ${result.buyerBalanceAfter}`);
  console.log(`Agent USDC atomic: ${result.agentBalanceAfter}`);
  console.log(`Receipt ${answer.receiptId}: ${answer.pair} ${answer.price} ${answer.status}`);
  console.log(`Sources: ${answer.sources.map((source) => `${source.source}=${source.value}`).join(", ")}`);
  console.log(`HCS #${answer.hcs.sequenceNumber}: ${answer.hcs.hashScanTxUrl}`);
  console.log(`Mirror message: ${answer.hcs.mirrorMessageUrl}`);
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
