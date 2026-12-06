import Link from "next/link";
import { Headlines, VotesTable } from "../../../components/receipt/SignalPanels";
import { PriceSources } from "../../../components/receipt/PriceSources";
import { chainSteps } from "../../../components/receipt/ChainSteps";
import { ProofBox } from "../../../components/receipt/ProofBox";
import { ProofChain } from "../../../components/receipt/ProofChain";
import { StatusPill } from "../../../components/StatusPill";
import { formatPrice, formatTime, getReceipt } from "../../../lib/api";
import type { ReceiptDetail } from "../../../lib/receipt-types";

export const dynamic = "force-dynamic";

function headline(receipt: ReceiptDetail): { query: string; value: string } {
  if (receipt.endpoint === "/v1/signal") {
    const confidence = receipt.confidence === undefined ? "" : ` ${Math.round(receipt.confidence * 100)}%`;
    return { query: receipt.asset ?? "", value: `${receipt.stance}${confidence}` };
  }
  return { query: receipt.pair ?? "", value: receipt.price === undefined ? "n/a" : formatPrice(receipt.price) };
}

const CHAIN_LABELS: Record<string, string> = { "hedera:testnet": "Hedera testnet", "hedera:mainnet": "Hedera mainnet" };
const chainLabel = (chain: string): string => CHAIN_LABELS[chain] ?? chain;

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const receipt = await getReceipt(id);
  if (!receipt) {
    return (
      <main>
        <section className="card">
          <h1>Receipt not found</h1>
          <p className="muted">
            No receipt <code>{id}</code> was found, or the agent is unreachable. <Link href="/receipts">Back to receipts</Link>
          </p>
        </section>
      </main>
    );
  }
  const { query, value } = headline(receipt);

  const { hcs } = receipt;

  return (
    <main>
      <p className="muted">
        <Link href="/receipts">← Receipts</Link>
      </p>
      <h1>
        <span className="mono">{receipt.endpoint}</span> {query}
      </h1>
      <p className="hero-number receipt-value">{value}</p>
      <p>
        <StatusPill status={receipt.status} /> <span className="badge">{chainLabel(receipt.chain)}</span>{" "}
        <span className="muted">{formatTime(receipt.timestamp)}</span>
      </p>
      {receipt.endpoint !== "/v1/signal" && receipt.notice ? <p className="notice">{receipt.notice}</p> : null}
      <section className="card">
        <h2>Proof chain</h2>
        <ProofChain
          steps={chainSteps(receipt)}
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
      {receipt.endpoint === "/v1/signal" ? (
        <>
          <VotesTable receipt={receipt} />
          <Headlines headlines={receipt.headlines} feeds={receipt.feeds} />
        </>
      ) : (
        <PriceSources sources={receipt.sources} failed={receipt.failedSources} />
      )}
      <ProofBox receipt={receipt} />
    </main>
  );
}
