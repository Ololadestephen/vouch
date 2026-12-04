import { createVouchClient } from "./index.js";

process.loadEnvFile(new URL("../../../.env", import.meta.url));

const { BUYER_ACCOUNT_ID, BUYER_PRIVATE_KEY } = process.env;
if (!BUYER_ACCOUNT_ID || !BUYER_PRIVATE_KEY) throw new Error("BUYER_ACCOUNT_ID and BUYER_PRIVATE_KEY are required in .env");

const vouch = createVouchClient({ accountId: BUYER_ACCOUNT_ID, privateKey: BUYER_PRIVATE_KEY });
const quote = await vouch.price("HBAR-USDC");
const verification = await vouch.verify(quote.receiptId);
const receipt = await vouch.receipt(quote.receiptId);
const books = await vouch.books();

console.log(`Pair ${quote.pair}: ${quote.price} ${quote.status}, ${quote.sources.length} sources`);
console.log(`Charged ${quote.priceAtomic} atomic USDC (receipt records ${receipt.payment?.priceAtomic ?? "none"})`);
console.log(`Receipt: ${vouch.receiptUrl(quote.receiptId)}`);
console.log(`Verify valid: ${verification.valid}`, JSON.stringify(verification.checks));
console.log(`HCS answers #${quote.hcs?.sequenceNumber}: ${quote.hcs?.hashScanTxUrl}`);
console.log(`Payment: ${receipt.payment?.hashScanTxUrl ?? "not attached yet"}`);
console.log(`Books: ${books.summary.paidCallsTotal} paid calls, base price ${books.summary.currentBasePriceAtomic} atomic`);
