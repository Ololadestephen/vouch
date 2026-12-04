import { hashScanFor, shortAccount } from "../../lib/api";
import type { ReceiptDetail } from "../../lib/receipt-types";
import { HashChip } from "../HashChip";
import { VerifyReceiptButton } from "../VerifyReceiptButton";

export function ProofBox({ receipt }: { receipt: ReceiptDetail }) {
  const { hcs, payment } = receipt;
  const hashScan = hashScanFor(receipt.chain);
  const paid = payment?.priceAtomic ? Number(payment.priceAtomic) / 1_000_000 : null;
  return (
    <section className="card">
      <h2>Proof</h2>
      <dl className="proof mono">
        <dt>Payload hash</dt>
        <dd>
          <HashChip value={receipt.payloadHash} />
        </dd>
        <dt>ECDSA signature</dt>
        <dd>
          <HashChip value={receipt.signature} />
        </dd>
        <dt>Signer</dt>
        <dd>
          <HashChip value={receipt.signerAddress} href={`${hashScan}/account/${receipt.signerAddress}`} />
        </dd>
        <dt>HCS topic and sequence</dt>
        <dd>
          {hcs ? (
            <>
              <a href={hcs.hashScanTopicUrl}>{hcs.topicId}</a> #{hcs.sequenceNumber} · <a href={hcs.hashScanTxUrl}>submit tx</a> ·{" "}
              <a href={hcs.mirrorMessageUrl}>mirror JSON</a>
            </>
          ) : (
            "not anchored"
          )}
        </dd>
        <dt>x402 payment</dt>
        <dd>
          {payment ? (
            <>
              <a href={payment.hashScanTxUrl}>{shortAccount(payment.paymentTxId)}</a>
              {payment.buyerAccountId ? (
                <>
                  {" "}
                  from <a href={`${hashScan}/account/${payment.buyerAccountId}`}>{payment.buyerAccountId}</a>
                </>
              ) : null}
              {paid === null ? "" : ` · ${paid.toFixed(6)} USDC`}
            </>
          ) : (
            "not paid yet"
          )}
        </dd>
      </dl>
      <VerifyReceiptButton
        input={{
          receiptId: receipt.receiptId,
          payloadJson: receipt.payloadJson,
          payloadHash: receipt.payloadHash,
          signature: receipt.signature,
          signerAddress: receipt.signerAddress,
          hcs: hcs && { topicId: hcs.topicId, sequenceNumber: hcs.sequenceNumber, mirrorMessageUrl: hcs.mirrorMessageUrl },
        }}
      />
    </section>
  );
}
