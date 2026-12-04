import { DirectoriesCard } from "../../components/agent/DirectoriesCard";
import { HealthCard } from "../../components/agent/HealthCard";
import { IdentityCard } from "../../components/agent/IdentityCard";
import { MainnetCard } from "../../components/agent/MainnetCard";
import { PolicyCard } from "../../components/agent/PolicyCard";
import { TachiInfoCard } from "../../components/TachiInfoCard";
import { getBooks, getHealth, getIdentity, getReceipts, getTachiBooks } from "../../lib/api";

export const dynamic = "force-dynamic";

export default async function AgentPage() {
  const [identity, health, books, latest, tachi] = await Promise.all([
    getIdentity(),
    getHealth(),
    getBooks(),
    getReceipts({ limit: 1 }),
    getTachiBooks(),
  ]);

  return (
    <main>
      <h1>Agent</h1>
      <p className="muted">Who Vouch is, what it reads, how it prices, and where to find it. Everything here is read live from the agent.</p>
      {identity ? (
        <IdentityCard identity={identity} />
      ) : (
        <section className="card">
          <h2>Identity</h2>
          <p className="muted">The identity record is unavailable right now because the agent is unreachable.</p>
        </section>
      )}
      {identity?.mainnet ? <MainnetCard mainnet={identity.mainnet} /> : null}
      <PolicyCard books={books} />
      <DirectoriesCard directories={identity?.directories ?? null} />
      {tachi?.configured ? <TachiInfoCard tachi={tachi} variant="agent" /> : null}
      <HealthCard health={health} lastReceipt={latest?.[0]} />
    </main>
  );
}
