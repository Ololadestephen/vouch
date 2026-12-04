import Link from "next/link";
import { type ReceiptRow, formatPrice, formatTime, shortAccount } from "../lib/api";
import { StatusPill } from "./StatusPill";

function value(row: ReceiptRow): string {
  if (row.endpoint === "/v1/signal") {
    return `${row.stance ?? "?"} ${row.confidence === undefined ? "" : `${Math.round(row.confidence * 100)}%`}`.trim();
  }
  return row.price === undefined ? "n/a" : formatPrice(row.price);
}

export function LiveFeed({ receipts, builders }: { receipts: ReceiptRow[] | null; builders: Set<string> }) {
  return (
    <section className="card">
      <h2>Live answers</h2>
      {receipts === null ? (
        <p className="muted">The agent is unreachable right now, so the feed is unavailable.</p>
      ) : receipts.length === 0 ? (
        <p className="muted">No paid calls yet</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Endpoint</th>
                <th>Pair / asset</th>
                <th className="num">Value</th>
                <th>Status</th>
                <th>Buyer</th>
                <th className="num">Paid (USDC)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {receipts.map((row) => {
                const buyer = row.payment?.buyerAccountId ?? null;
                const paid = row.payment?.priceAtomic ? Number(row.payment.priceAtomic) / 1_000_000 : null;
                return (
                  <tr key={row.receiptId}>
                    <td>{formatTime(row.createdAt)}</td>
                    <td className="mono">{row.endpoint}</td>
                    <td className="mono">{row.pair ?? row.asset}</td>
                    <td className="num">{value(row)}</td>
                    <td>
                      <StatusPill status={row.status} />
                    </td>
                    <td className="mono">
                      {shortAccount(buyer)}
                      {buyer && builders.has(buyer) ? <span className="tag">builder</span> : null}
                    </td>
                    <td className="num">{paid === null ? "unpaid" : paid.toFixed(6)}</td>
                    <td>
                      <Link href={`/receipts/${row.receiptId}`}>receipt →</Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
