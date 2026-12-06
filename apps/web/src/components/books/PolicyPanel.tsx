import { formatTime } from "../../lib/api";
import type { Books } from "../../lib/books-types";

const usdc = (atomic: string): string => `${Number(atomic) / 1_000_000} USDC`;

export function PolicyPanel({ books }: { books: Books }) {
  const { pricingPolicy, summary } = books;
  const last = pricingPolicy.lastEvaluation;
  return (
    <section className="card">
      <div className="policy-grid">
        <div>
          <h2>Pricing policy</h2>
          <p className="muted">{pricingPolicy.rule}</p>
          <dl className="proof">
            <dt>Base price</dt>
            <dd className="mono">
              {usdc(pricingPolicy.currentBasePriceAtomic)} ({pricingPolicy.currentBasePriceAtomic} atomic)
            </dd>
            <dt>Disputed price</dt>
            <dd className="mono">{summary.currentDisputedPriceUsdc} USDC (50% off)</dd>
            <dt>Paid inputs</dt>
            <dd>{pricingPolicy.paidInputsPaused ? "paused (runway low)" : "active"}</dd>
            <dt>Last evaluation</dt>
            <dd>{last ? `${last.action}: ${last.reason} (${formatTime(last.evaluatedAt)})` : "none since the last restart"}</dd>
          </dl>
        </div>
        <div>
          <h2>Autonomous price changes</h2>
          {pricingPolicy.recentChanges.length === 0 ? (
            <p className="muted">No price changes yet</p>
          ) : (
            <ul className="changes">
              {pricingPolicy.recentChanges.map((change) => (
                <li key={change.id}>
                  <span className="mono">
                    {usdc(change.previousPriceAtomic)} → {usdc(change.newPriceAtomic)}
                  </span>
                  <div className="muted">
                    {formatTime(change.createdAt)}
                    {change.runwayDays === null ? "" : ` · runway ${change.runwayDays.toFixed(1)}d`}
                  </div>
                  <div>{change.reason}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
