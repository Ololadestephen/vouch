import { KpiRail } from "../components/KpiRail";
import { OverviewHero } from "../components/OverviewHero";
import { TrackRecordCard } from "../components/TrackRecordCard";
import { NetworkSwitch } from "../components/NetworkSwitch";
import { LiveFeed } from "../components/LiveFeed";
import { TryItCard } from "../components/TryItCard";
import Link from "next/link";
import { AGENT_URL, type HederaNetworkParam, getBooks, getReceipts, getTachiBooks, getTrackRecord } from "../lib/api";

export const dynamic = "force-dynamic";

export default async function Overview({ searchParams }: { searchParams: Promise<{ network?: string }> }) {
  const network: HederaNetworkParam = (await searchParams).network === "mainnet" ? "mainnet" : "testnet";
  const [books, receipts, tachi, trackRecord] = await Promise.all([
    getBooks(network),
    getReceipts({ limit: 15, network }),
    getTachiBooks(),
    getTrackRecord(),
  ]);
  const builders = new Set(books?.entries.filter((entry) => entry.isBuilder).map((entry) => entry.counterparty));

  return (
    <main>
      {books ? (
        <>
          <OverviewHero books={books} trackRecord={trackRecord} network={network} />
          <KpiRail books={books} network={network} />
        </>
      ) : (
        <section className="card hero">
          <div className="hero-top">
            <NetworkSwitch basePath="/" active={network} />
          </div>
          <h1>Market data an agent can check, from an agent that pays its own way.</h1>
          <p className="muted">
            {network === "mainnet"
              ? "Mainnet books are unavailable right now."
              : "The books are unavailable right now because the agent is unreachable."}
          </p>
        </section>
      )}
      {tachi?.configured ? (
        <p>
          <Link href="/books#tachi" className="chip">
            Also sold on Bitcoin via Tachi →
          </Link>
        </p>
      ) : null}
      <div className="grid12">
        <div className="col-8">
          <LiveFeed receipts={receipts} builders={builders} />
        </div>
        <div className="col-4">
          <TryItCard agentUrl={AGENT_URL} />
        </div>
      </div>
      <TrackRecordCard key={network} trackRecord={trackRecord} initialNetwork={network} />
    </main>
  );
}
