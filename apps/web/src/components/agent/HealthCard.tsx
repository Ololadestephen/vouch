import Link from "next/link";
import { HASHSCAN, type ReceiptRow, formatTime } from "../../lib/api";
import type { Health } from "../../lib/identity-types";

function readiness(configured: boolean): string {
  return configured ? "configured" : "not configured";
}

export function HealthCard({ health, lastReceipt }: { health: Health | null; lastReceipt: ReceiptRow | undefined }) {
  return (
    <section className="card">
      <h2>Live health</h2>
      {health ? (
        <dl className="proof">
          <dt>Agent</dt>
          <dd>
            <span className={`status ${health.status === "ok" ? "agreed" : "disputed"}`}>{health.status === "ok" ? "OK" : health.status}</span>{" "}
            <span className="mono">{health.network}</span>
          </dd>
          <dt>Classifiers</dt>
          <dd>
            TypeSafe Jev: {readiness(health.signalConfigured.jev)} · NEAR AI: {readiness(health.signalConfigured.nearai)}
          </dd>
          <dt>Last answer</dt>
          <dd>
            {lastReceipt ? (
              <>
                {formatTime(lastReceipt.createdAt)} · <Link href={`/receipts/${lastReceipt.receiptId}`}>receipt →</Link>
              </>
            ) : (
              "none yet"
            )}
          </dd>
          <dt>HCS topics</dt>
          <dd className="mono">
            {health.hcsAnswersTopicId ? <a href={`${HASHSCAN}/topic/${health.hcsAnswersTopicId}`}>answers {health.hcsAnswersTopicId}</a> : null}{" "}
            {health.hcsLedgerTopicId ? <a href={`${HASHSCAN}/topic/${health.hcsLedgerTopicId}`}>ledger {health.hcsLedgerTopicId}</a> : null}
          </dd>
        </dl>
      ) : (
        <p>
          <span className="status disputed">UNREACHABLE</span> <span className="muted">The agent did not answer its health check.</span>
        </p>
      )}
    </section>
  );
}
