import { formatTime, hashScanFor, shortAccount } from "../../lib/api";
import type { ReceiptDetail } from "../../lib/receipt-types";
import { Disclosure } from "../Disclosure";
import { HashChip } from "../HashChip";

export function ProofBox({ receipt }: { receipt: ReceiptDetail }) {
  const { hcs, payment } = receipt;
  const hashScan = hashScanFor(receipt.chain);
  const paid = payment?.priceAtomic ? Number(payment.priceAtomic) / 1_000_000 : null;
  return (
    <Disclosure title="Raw proof">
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
      {receipt.sources && receipt.sources.length > 0 ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Source</th>
                <th>Fetched at</th>
                <th>Source hash</th>
              </tr>
            </thead>
            <tbody>
              {receipt.sources.map((row) => (
                <tr key={row.source}>
                  <td className="mono">{row.source}</td>
                  <td>{formatTime(row.fetchedAt)}</td>
                  <td>
                    <HashChip value={row.sourceHash} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Disclosure>
  );
}
