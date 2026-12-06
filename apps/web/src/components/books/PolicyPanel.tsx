import { formatTime } from "../../lib/api";
import type { Books, PriceChange } from "../../lib/books-types";
import { Disclosure } from "../Disclosure";

const usdc = (atomic: string): string => `${Number(atomic) / 1_000_000} USDC`;
const RECENT_CHANGES = 3;

function ChangeList({ changes }: { changes: PriceChange[] }) {
  return (
    <ul className="changes">
      {changes.map((change) => (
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
  );
}

export function PolicyPanel({ books }: { books: Books }) {
  const { pricingPolicy } = books;
  const last = pricingPolicy.lastEvaluation;
  const recent = pricingPolicy.recentChanges.slice(0, RECENT_CHANGES);
  const earlier = pricingPolicy.recentChanges.slice(RECENT_CHANGES);
  return (
    <>
      <section className="card">
        <div className="policy-grid">
          <div>
            <h2>Pricing policy</h2>
            <p className="muted">{pricingPolicy.rule}</p>
            <dl className="proof">
              <dt>Paid inputs</dt>
              <dd>{pricingPolicy.paidInputsPaused ? "paused (runway low)" : "active"}</dd>
              <dt>Last evaluation</dt>
              <dd>{last ? `${last.action}: ${last.reason} (${formatTime(last.evaluatedAt)})` : "none since the last restart"}</dd>
            </dl>
          </div>
          <div>
            <h2>Autonomous price changes</h2>
            {recent.length === 0 ? <p className="muted">No price changes yet</p> : <ChangeList changes={recent} />}
          </div>
        </div>
      </section>
      {earlier.length > 0 ? (
        <Disclosure title={`Earlier changes (${earlier.length})`}>
          <ChangeList changes={earlier} />
        </Disclosure>
      ) : null}
    </>
  );
}
