import { formatTime, shortAccount } from "../../lib/api";
import type { TachiBooks } from "../../lib/tachi-types";
import { HashChip } from "../HashChip";

const tusdc = (atomic: string): string => (Number(atomic) / 1_000_000).toFixed(6);

export function TachiSection({ tachi }: { tachi: TachiBooks }) {
  const { summary } = tachi;
  return (
    <section id="tachi" className="card">
      <h2>Tachi (Bitcoin Signet · test tokens, excluded from Hedera totals)</h2>
      <dl className="proof">
        <dt>VouchBilling</dt>
        <dd className="mono">
          {tachi.billingAddress ? <a href={`${tachi.explorerBase}/address/${tachi.billingAddress}`}>{tachi.billingAddress}</a> : "n/a"}
        </dd>
        <dt>VouchTestUSD (tUSDC)</dt>
        <dd className="mono">
          {tachi.tokenAddress ? <a href={`${tachi.explorerBase}/address/${tachi.tokenAddress}`}>{tachi.tokenAddress}</a> : "n/a"}
        </dd>
        <dt>Chain ID</dt>
        <dd className="mono">{tachi.chainId}</dd>
        <dt>Charges</dt>
        <dd>{summary.totalChargesCount}</dd>
        {summary.totalTestTokensAtomic === "0" ? null : (
          <>
            <dt>tUSDC collected</dt>
            <dd className="mono">{tusdc(summary.totalTestTokensAtomic)}</dd>
          </>
        )}
        <dt>Daily-cap rejections</dt>
        <dd>{summary.capRejectionsCount}</dd>
        <dt>Unique buyers</dt>
        <dd>{summary.uniqueBuyers}</dd>
      </dl>
      {tachi.entries.length === 0 ? (
        <p className="muted">No Tachi events yet</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Kind</th>
                <th>Endpoint</th>
                <th>Buyer</th>
                <th className="num">Amount (tUSDC)</th>
                <th>Receipt hash</th>
                <th>Signet tx</th>
              </tr>
            </thead>
            <tbody>
              {tachi.entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatTime(entry.timestamp)}</td>
                  <td>
                    <span className={`type ${entry.kind === "charge" ? "revenue" : "cost"}`}>{entry.kind}</span>
                  </td>
                  <td className="mono">
                    {entry.endpoint} {entry.query}
                  </td>
                  <td className="mono">{shortAccount(entry.buyerAddress)}</td>
                  <td className="num">{tusdc(entry.amountAtomic)}</td>
                  <td>{entry.receiptHash ? <HashChip value={entry.receiptHash} /> : <span className="muted">{entry.reason ?? "n/a"}</span>}</td>
                  <td className="mono">{entry.explorerTxUrl ? <a href={entry.explorerTxUrl}>tx</a> : "n/a"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
