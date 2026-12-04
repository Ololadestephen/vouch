import {
  hashScanTopicUrl,
  hashScanTxUrl,
  mirrorTopicMessageUrl,
} from "./chains/hedera/client.js";
import type { AgentConfig } from "./config.js";
import { SIGNAL_ENDPOINT, parsePricePayload, parseSignalPayload } from "./receipts/service.js";
import type { ReceiptHcs, StoredReceipt } from "./storage/receipts-db.js";

export function createReceiptView(config: Pick<AgentConfig, "mirrorUrl" | "publicBaseUrl">) {
  const hcsLinks = (hcs: ReceiptHcs) => ({
    ...hcs,
    hashScanTxUrl: hashScanTxUrl(hcs.transactionId),
    hashScanTopicUrl: hashScanTopicUrl(hcs.topicId),
    mirrorMessageUrl: mirrorTopicMessageUrl(config.mirrorUrl, hcs.topicId, hcs.sequenceNumber),
  });

  function answerFields(receipt: StoredReceipt) {
    if (receipt.endpoint === SIGNAL_ENDPOINT) {
      const { timestamp, ...payload } = parseSignalPayload(receipt.payloadJson);
      return { ...payload, timestamp, confidence: receipt.price };
    }
    const payload = parsePricePayload(receipt.payloadJson);
    return { ...payload, price: receipt.price };
  }

  return {
    hcsLinks,
    receipt(receipt: StoredReceipt) {
      return {
        receiptId: receipt.id,
        endpoint: receipt.endpoint,
        ...answerFields(receipt),
        status: receipt.status,
        payloadHash: receipt.payloadHash,
        signature: receipt.signature,
        signerAddress: receipt.signerAddress,
        chain: receipt.chain,
        hcs: receipt.hcs && hcsLinks(receipt.hcs),
        receiptUrl: `${config.publicBaseUrl}/v1/receipt/${receipt.id}`,
        createdAt: receipt.createdAt,
        payment: receipt.payment && { ...receipt.payment, hashScanTxUrl: hashScanTxUrl(receipt.payment.paymentTxId) },
      };
    },
  };
}
