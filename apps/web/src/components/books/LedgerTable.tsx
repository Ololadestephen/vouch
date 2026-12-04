import { formatTime, formatUsd, shortAccount } from "../../lib/api";
import type { LedgerEntry } from "../../lib/books-types";

function signed(entry: LedgerEntry): string {
  const sign = entry.type === "revenue" ? "+" : "−";
  return `${sign}${formatUsd(entry.amountUsd)}`;
}

export function LedgerTable({ entries }: { entries: LedgerEntry[] }) {
  return (
    <section className="card" id="ledger">
      <h2>Ledger</h2>
      {entries.length === 0 ? (
        <p className="muted">No ledger events yet</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Type</th>
                <th>Counterparty</th>
                <th className="num">Amount</th>
                <th>Memo</th>
                <th>Proof</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatTime(entry.timestamp)}</td>
                  <td>
                    <span className={`type ${entry.type}`}>{entry.type}</span>
                  </td>
                  <td className="mono">
                    {shortAccount(entry.counterparty)}
                    {entry.isBuilder ? <span className="tag">builder</span> : null}
                  </td>
                  <td className={`num ${entry.type === "revenue" ? "good" : "bad"}`}>{signed(entry)}</td>
                  <td className="wrap-text">{entry.memo}</td>
                  <td className="mono">
                    {entry.hashScanTxUrl ? <a href={entry.hashScanTxUrl}>tx</a> : null}
                    {entry.hcsHashScanTxUrl ? (
                      <>
                        {" "}
                        <a href={entry.hcsHashScanTxUrl}>ledger #{entry.hcsSequenceNumber}</a>{" "}
                        {entry.hcsMirrorMessageUrl ? <a href={entry.hcsMirrorMessageUrl}>json</a> : null}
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
