import type { FailedRow, SourceRow } from "../../lib/receipt-types";

export function PriceSources({ sources, failed }: { sources?: SourceRow[]; failed?: FailedRow[] }) {
  return (
    <section className="card">
      <h2>Sources</h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th className="num">Value</th>
              <th className="num">Deviation from median</th>
              <th>Quorum</th>
            </tr>
          </thead>
          <tbody>
            {sources?.map((row) => (
              <tr key={row.source} className={row.outlier ? "outlier" : undefined}>
                <td className="mono">{row.source}</td>
                <td className="num">{row.value}</td>
                <td className="num">{(row.deviationPct * 100).toFixed(3)}%</td>
                <td>{row.outlier ? <span className="status disputed">OUTLIER</span> : <span className="badge">IN QUORUM</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {failed && failed.length > 0 ? (
        <p className="muted">Failed sources: {failed.map((row) => `${row.source} (${row.error})`).join(", ")}</p>
      ) : null}
    </section>
  );
}
