import Link from "next/link";
import { type Books, type HederaNetworkParam, booksPath } from "../lib/api";
import type { TrackRecordResponse } from "../lib/track-record-types";
import { CountUp } from "./CountUp";
import { NetworkSwitch } from "./NetworkSwitch";
import { LiveIndicator } from "./LiveIndicator";
import { Sparkline } from "./Sparkline";

export function OverviewHero({ books, trackRecord, network }: { books: Books; trackRecord: TrackRecordResponse | null; network: HederaNetworkParam }) {
  const net = books.summary.netOutsideProfitUsd;
  const record = trackRecord?.[network];
  return (
    <section className="card hero">
      <div className="hero-top">
        <NetworkSwitch basePath="/" active={network} />
        {record?.lastHcsSequence != null && record.lastAnswerHcsUrl && record.lastAnswerAt ? (
          <LiveIndicator sequence={record.lastHcsSequence} url={record.lastAnswerHcsUrl} lastAnswerAt={record.lastAnswerAt} />
        ) : null}
      </div>
      <div className="hero-grid">
        <Link href={booksPath(network)} className="hero-stat">
          <span className="micro">Net outside profit · Hedera {network}</span>
          <span className={`hero-number${net >= 0 ? " up" : ""}`}>
            <CountUp value={net} kind="usd" />
          </span>
          <span className="muted">Builder wallets excluded</span>
        </Link>
        <div>
          <h1>Market data an agent can check, from an agent that pays its own way.</h1>
          <p className="muted">
            Vouch asks independent sources, answers only when they agree, signs the answer and anchors it on Hedera. Every
            number below links to its proof.
          </p>
        </div>
      </div>
      <Sparkline series={books.cumulativeSeries} />
    </section>
  );
}
