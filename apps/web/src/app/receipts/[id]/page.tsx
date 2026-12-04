import Link from "next/link";
import { Headlines, VotesTable } from "../../../components/receipt/SignalPanels";
import { PriceSources } from "../../../components/receipt/PriceSources";
import { ProofBox } from "../../../components/receipt/ProofBox";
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

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const receipt = await getReceipt(id);
  if (!receipt) {
    return (
      <main>
        <h1>Receipt not found</h1>
        <p className="muted">
          No receipt <code>{id}</code> was found, or the agent is unreachable. <Link href="/receipts">Back to receipts</Link>
        </p>
      </main>
    );
  }
  const { query, value } = headline(receipt);

  return (
    <main>
      <p className="muted">
        <Link href="/receipts">← Receipts</Link>
      </p>
      <h1>
        <span className="mono">{receipt.endpoint}</span> {query}
      </h1>
      <p>
        <span className="mono value-big">{value}</span> <StatusPill status={receipt.status} />{" "}
        <span className="badge">{receipt.chain === "hedera:testnet" ? "Hedera testnet" : receipt.chain}</span>{" "}
        <span className="muted">{formatTime(receipt.timestamp)}</span>
      </p>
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
