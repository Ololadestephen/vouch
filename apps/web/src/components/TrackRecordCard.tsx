"use client";

import { useState } from "react";
import { ratioWidth, scaleToMax, segmentOpacity, stackWidths } from "../lib/bars";
import type { HederaNetworkParam } from "../lib/api";
import { formatDate } from "../lib/format";
import type { NetworkTrackRecord, TrackRecordExample, TrackRecordResponse } from "../lib/track-record-types";
import { CountUp } from "./CountUp";
import { ProofLink } from "./ProofLink";

const percent = (value: number | null): React.ReactNode =>
  value === null ? "n/a" : <CountUp value={value} kind="pct1" />;

function Proofs({ examples }: { examples: TrackRecordExample[] }) {
  if (examples.length === 0) return <span className="muted">none yet</span>;
  return (
    <span className="proofs">
      {examples.map((example) => (
        <span key={example.receiptId} className="proof-pair">
          <ProofLink internal href={`/receipts/${example.receiptId}`}>
            receipt
          </ProofLink>{" "}
          <ProofLink href={example.hcsMirrorMessageUrl}>HCS #{example.hcsSequenceNumber}</ProofLink>
        </span>
      ))}
    </span>
  );
}

function Bar({ width, tone, opacity }: { width: number; tone: "up" | "warn" | "accent" | "line"; opacity?: number }) {
  return <span className={`bar-fill ${tone}`} style={{ "--w": `${width}%`, opacity } as React.CSSProperties} />;
}

function AnswersBlock({ record }: { record: NetworkTrackRecord }) {
  const uptime = record.uptimeSinceLaunch;
  return (
    <div className="tr-block">
      <p className="micro">HCS answers</p>
      <p className="tr-big mono">
        <CountUp value={record.totalAnswers} kind="int" />
      </p>
      <p className="muted">
        {record.priceAnswers} price · {record.signalAnswers} signal
      </p>
      <p>
        <ProofLink href={record.hcsAnswersTopicUrl}>topic {record.hcsAnswersTopicId}</ProofLink>{" "}
        <span className="muted mono">{uptime?.hcsSequenceRange ?? "no messages yet"}</span>
      </p>
      <p className="micro">Uptime since launch</p>
      <p className="mono">{uptime ? `${uptime.elapsedHours} h` : "n/a"}</p>
      {uptime ? <p className="muted">{uptime.activeHours} active UTC hours</p> : null}
      <p>
        {record.firstAnswerHcsUrl && record.lastAnswerHcsUrl ? (
          <>
            <ProofLink href={record.firstAnswerHcsUrl}>first #{record.firstHcsSequence}</ProofLink>{" "}
            <ProofLink href={record.lastAnswerHcsUrl}>latest #{record.lastHcsSequence}</ProofLink>
            {record.firstAnswerAt ? <span className="muted"> since {formatDate(record.firstAnswerAt)}</span> : null}
          </>
        ) : (
          <span className="muted">no anchored answers yet</span>
        )}
      </p>
    </div>
  );
}

function AgreementBlock({ record }: { record: NetworkTrackRecord }) {
  const agreedWidth = ratioWidth(record.agreedCount, record.totalAnswers);
  return (
    <div className="tr-block">
      <p className="micro">Agreed vs disputed</p>
      <div className="bar" role="img" aria-label={`${record.agreedCount} agreed, ${record.disputedCount} disputed`}>
        <Bar width={agreedWidth} tone="up" />
        <Bar width={record.totalAnswers === 0 ? 0 : 100 - agreedWidth} tone="warn" />
      </div>
      <div className="legend-row">
        <span className="status agreed">AGREED</span>
        <span className="mono">
          {record.agreedCount} · {percent(record.agreedRate)}
        </span>
        <Proofs examples={record.agreedExamples.slice(0, 1)} />
      </div>
      <div className="legend-row">
        <span className="status disputed">DISPUTED</span>
        <span className="mono">
          {record.disputedCount} · {percent(record.disputedRate)}
        </span>
        <Proofs examples={record.disputedExamples.slice(0, 1)} />
      </div>
    </div>
  );
}

function OutliersBlock({ record }: { record: NetworkTrackRecord }) {
  const lead = record.outliersBySource.find((entry) => entry.examples.length > 0)?.examples[0];
  const barWidths = scaleToMax(record.outliersBySource.map((entry) => entry.samplesSeen === 0 ? 0 : entry.outliersCaught / entry.samplesSeen));
  return (
    <div className="tr-block">
      <p className="micro">Outliers caught per source</p>
      <p className="mono">
        <CountUp value={record.totalOutliersCaught} kind="int" /> outliers caught ·{" "}
        <CountUp value={record.totalSourceFailuresCaught} kind="int" /> source failures caught
      </p>
      <p>
        {lead ? <Proofs examples={[lead]} /> : <ProofLink href={record.hcsAnswersTopicUrl}>topic {record.hcsAnswersTopicId}</ProofLink>}
      </p>
      {record.outliersBySource.length === 0 ? (
        <p className="muted">No outliers or failures recorded yet</p>
      ) : (
        <ul className="src-list">
          {record.outliersBySource.map((entry, index) => (
            <li key={entry.source}>
              <span className="mono">{entry.source}</span>
              <span className="bar slim">
                <Bar width={barWidths[index] ?? 0} tone="warn" />
              </span>
              <span className="mono">
                {entry.outliersCaught} / {entry.samplesSeen}
              </span>
              <span className="muted mono">{entry.failuresCaught} failures</span>
              <span className="src-proofs">
                <Proofs examples={entry.examples} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function VotesBlock({ record }: { record: NetworkTrackRecord }) {
  const widths = stackWidths(record.signalVoteSplits.map((split) => split.count));
  return (
    <div className="tr-block">
      <p className="micro">Signal vote splits</p>
      {record.signalVoteSplits.length === 0 ? (
        <p className="muted">No signal answers yet</p>
      ) : (
        <>
          <div className="bar" role="img" aria-label="Signal vote splits">
            {record.signalVoteSplits.map((split, index) => (
              <Bar key={split.bucket} width={widths[index] ?? 0} tone="accent" opacity={segmentOpacity(index)} />
            ))}
          </div>
          <ul className="src-list votes">
            {record.signalVoteSplits.map((split, index) => (
              <li key={split.bucket}>
                <span className="swatch" style={{ opacity: segmentOpacity(index) }} />
                <span>
                  <span className="mono">{split.bucket}</span> <span className="muted">{split.label}</span>
                </span>
                <span className="mono">{split.count}</span>
                <span className="mono">{percent(split.share)}</span>
                <span className="src-proofs">
                  <Proofs examples={split.examples} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function TrackRecordCard({ trackRecord, initialNetwork }: { trackRecord: TrackRecordResponse | null; initialNetwork: HederaNetworkParam }) {
  const [network, setNetwork] = useState<HederaNetworkParam>(initialNetwork === "mainnet" && trackRecord?.mainnet ? "mainnet" : "testnet");
  const record = network === "mainnet" ? trackRecord?.mainnet : trackRecord?.testnet;
  return (
    <section className="card">
      <div className="books-head">
        <h2>Track record</h2>
        {trackRecord ? (
          <nav className="switch" aria-label="Network">
            <button type="button" className={network === "testnet" ? "active" : undefined} onClick={() => setNetwork("testnet")}>
              Hedera testnet ({trackRecord.testnet.totalAnswers})
            </button>
            {trackRecord.mainnet ? (
              <button type="button" className={network === "mainnet" ? "active" : undefined} onClick={() => setNetwork("mainnet")}>
                Hedera mainnet ({trackRecord.mainnet.totalAnswers})
              </button>
            ) : null}
          </nav>
        ) : null}
      </div>
      <p className="muted">
        Built strictly from receipts already on Hedera Consensus Service — why agents pay instead of trusting one free feed.
      </p>
      {record ? (
        <div className="tr-grid">
          <AnswersBlock record={record} />
          <AgreementBlock record={record} />
          <OutliersBlock record={record} />
          <VotesBlock record={record} />
        </div>
      ) : (
        <p className="muted">The track record is unavailable right now.</p>
      )}
    </section>
  );
}
