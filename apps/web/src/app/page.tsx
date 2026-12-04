import { KpiStrip } from "../components/KpiStrip";
import { LiveFeed } from "../components/LiveFeed";
import { TryItCard } from "../components/TryItCard";
import { AGENT_URL, getBooks, getReceipts } from "../lib/api";

export const dynamic = "force-dynamic";

export default async function Overview() {
  const [books, receipts] = await Promise.all([getBooks(), getReceipts({ limit: 15 })]);
  const builders = new Set(books?.entries.filter((entry) => entry.isBuilder).map((entry) => entry.counterparty));

  return (
    <main>
      <h1>Market data an agent can check, from an agent that pays its own way.</h1>
      <p className="muted">
        Vouch asks independent sources, answers only when they agree, signs the answer and anchors it on Hedera. Every
        number below links to its proof.
      </p>
      {books ? (
        <KpiStrip books={books} />
      ) : (
        <p className="muted">The books are unavailable right now because the agent is unreachable.</p>
      )}
      <div className="grid12">
        <div className="col-8">
          <LiveFeed receipts={receipts} builders={builders} />
        </div>
        <div className="col-4">
          <TryItCard agentUrl={AGENT_URL} />
        </div>
      </div>
    </main>
  );
}
