import Link from "next/link";
import type { CSSProperties } from "react";
import { type ReceiptRow, formatClock, formatPrice, formatTime, shortAccount } from "../lib/api";
import { sourceDots } from "../lib/source-dots";
import { StatusPill } from "./StatusPill";

function value(row: ReceiptRow): string {
  if (row.endpoint === "/v1/signal") {
    return `${row.stance ?? "?"} ${row.confidence === undefined ? "" : `${Math.round(row.confidence * 100)}%`}`.trim();
  }
  return row.price === undefined ? "n/a" : formatPrice(row.price);
}

function paidCell(row: ReceiptRow, paid: number | null) {
  if (paid === null) return "unpaid";
  return row.payment ? <a href={row.payment.hashScanTxUrl}>{paid.toFixed(6)}</a> : paid.toFixed(6);
}

function Dots({ row }: { row: ReceiptRow }) {
  const { dots, label } = sourceDots(row);
  return (
    <span className="dots" role="img" aria-label={label}>
      {dots.map((dot, index) => (
        <span key={`${dot.title}-${index}`} className={`dot ${dot.kind}`} title={dot.title} />
      ))}
    </span>
  );
}

const COMPACT_ROWS = 6;

function CompactRows({ receipts, allHref }: { receipts: ReceiptRow[]; allHref: string }) {
  return (
    <div className="ticker compact">
      {receipts.slice(0, COMPACT_ROWS).map((row, index) => (
        <Link
          key={row.receiptId}
          href={`/receipts/${row.receiptId}`}
          className="ticker-row"
          style={{ "--i": index } as CSSProperties}
        >
          <span className="t-time mono">{formatClock(row.createdAt)}</span>
          <span className="t-pair mono">
            {row.pair ?? row.asset}
            <span className="muted"> {row.endpoint === "/v1/signal" ? "signal" : "price"}</span>
          </span>
          <span className="t-value num">{value(row)}</span>
          <span className="t-dots">
            <Dots row={row} />
          </span>
          <span className="t-status">
            <StatusPill status={row.status} />
          </span>
          <span className="t-link" aria-hidden="true">
            →
          </span>
        </Link>
      ))}
      <p className="all-link">
        <Link href={allHref}>All receipts →</Link>
      </p>
    </div>
  );
}

export function LiveFeed({
  receipts,
  builders,
  title = "Live answers",
  emptyText = "No paid calls yet",
  allHref,
}: {
  receipts: ReceiptRow[] | null;
  builders: Set<string>;
  title?: string;
  emptyText?: string;
  allHref?: string;
}) {
  return (
    <section className="card">
      <h2>{title}</h2>
      {receipts === null ? (
        <p className="muted">The agent is unreachable right now, so the feed is unavailable.</p>
      ) : receipts.length === 0 ? (
        <p className="muted">{emptyText}</p>
      ) : allHref ? (
        <CompactRows receipts={receipts} allHref={allHref} />
      ) : (
        <div className="ticker" role="table" aria-label={title}>
          <div className="ticker-head micro" role="row">
            <span role="columnheader">Time</span>
            <span role="columnheader">Pair / asset</span>
            <span role="columnheader" className="r">
              Value
            </span>
            <span role="columnheader">Sources</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">Buyer</span>
            <span role="columnheader" className="r">
              Paid (USDC)
            </span>
            <span role="columnheader" />
          </div>
          {receipts.map((row, index) => {
            const buyer = row.payment?.buyerAccountId ?? null;
            const paid = row.payment?.priceAtomic ? Number(row.payment.priceAtomic) / 1_000_000 : null;
            return (
              <div key={row.receiptId} className="ticker-row" role="row" style={{ "--i": Math.min(index, 12) } as CSSProperties}>
                <span className="t-time mono" role="cell">
                  {formatTime(row.createdAt)}
                </span>
                <span className="t-pair mono" role="cell">
                  {row.endpoint}
                  <span className="muted"> {row.pair ?? row.asset}</span>
                </span>
                <span className="t-value num" role="cell">
                  {value(row)}
                </span>
                <span className="t-dots" role="cell">
                  <Dots row={row} />
                </span>
                <span className="t-status" role="cell">
                  <StatusPill status={row.status} />
                </span>
                <span className="t-buyer mono" role="cell">
                  {shortAccount(buyer)}
                  {buyer && builders.has(buyer) ? <span className="tag">builder</span> : null}
                </span>
                <span className="t-paid num" role="cell">
                  {paidCell(row, paid)}
                </span>
                <span className="t-link" role="cell">
                  <Link href={`/receipts/${row.receiptId}`} className="arrow-link">
                    receipt <span aria-hidden="true">→</span>
                  </Link>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
