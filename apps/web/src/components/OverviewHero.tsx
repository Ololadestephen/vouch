import Link from "next/link";
import type { Books } from "../lib/api";
import type { TrackRecordResponse } from "../lib/track-record-types";
import { CountUp } from "./CountUp";
import { LiveIndicator } from "./LiveIndicator";
import { Sparkline } from "./Sparkline";

export function OverviewHero({ books, trackRecord }: { books: Books; trackRecord: TrackRecordResponse | null }) {
  const net = books.summary.netOutsideProfitUsd;
  const testnet = trackRecord?.testnet;
  return (
    <section className="card hero">
      {testnet?.lastHcsSequence != null && testnet.lastAnswerHcsUrl && testnet.lastAnswerAt ? (
        <LiveIndicator sequence={testnet.lastHcsSequence} url={testnet.lastAnswerHcsUrl} lastAnswerAt={testnet.lastAnswerAt} />
      ) : null}
      <div className="hero-grid">
        <Link href="/books" className="hero-stat">
          <span className="micro">Net outside profit · Hedera testnet</span>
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
