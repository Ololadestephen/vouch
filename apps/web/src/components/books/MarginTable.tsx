import Link from "next/link";
import { formatTime, formatUsd, shortAccount } from "../../lib/api";
import type { MarginRow } from "../../lib/books-types";
import { StatusPill } from "../StatusPill";

function statusOf(row: MarginRow): "AGREED" | "DISPUTED" | "PENDING" {
  return row.status === "AGREED" || row.status === "DISPUTED" ? row.status : "PENDING";
}

export function MarginTable({ rows }: { rows: MarginRow[] }) {
  return (
    <section className="card">
      <h2>Margin per sale</h2>
      <p className="muted">Each sale after its share of paid inputs and its HCS fee.</p>
      {rows.length === 0 ? (
        <p className="muted">No sales yet</p>
      ) : (
        <div className="scroll tall">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Query</th>
                <th>Status</th>
                <th>Buyer</th>
                <th className="num">Revenue</th>
                <th className="num">Cost</th>
                <th className="num">Margin</th>
                <th className="num">Margin %</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.receiptId}-${row.timestamp}`}>
                  <td>{formatTime(row.timestamp)}</td>
                  <td className="mono">{row.pair ?? "n/a"}</td>
                  <td>
                    <StatusPill status={statusOf(row)} />
                  </td>
                  <td className="mono">
                    {shortAccount(row.buyerAccountId)}
                    {row.isBuilder ? <span className="tag">builder</span> : null}
                  </td>
                  <td className="num">{formatUsd(row.revenueUsd)}</td>
                  <td className="num">{formatUsd(row.allocatedCostUsd)}</td>
                  <td className="num good">{formatUsd(row.marginUsd)}</td>
                  <td className="num good">{(row.marginPct * 100).toFixed(1)}%</td>
                  <td>
                    {row.receiptId ? <Link href={`/receipts/${row.receiptId}`}>receipt →</Link> : null}
                    {row.paymentHashScanUrl ? (
                      <>
                        {" "}
                        <a href={row.paymentHashScanUrl}>payment</a>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
