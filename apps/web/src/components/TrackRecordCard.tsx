"use client";

import { useState } from "react";
import type { HederaNetworkParam } from "../lib/api";
import { ratioWidth, scaleToMax, segmentOpacity, stackWidths } from "../lib/bars";
import { formatDate } from "../lib/format";
import type { NetworkTrackRecord, TrackRecordResponse } from "../lib/track-record-types";
import { CountUp } from "./CountUp";
import { ProofLink } from "./ProofLink";

function Linked({ href, children }: { href: string | undefined; children: React.ReactNode }) {
  return href ? <a href={href}>{children}</a> : <>{children}</>;
}

const percent = (value: number | null): React.ReactNode =>
  value === null ? "n/a" : <CountUp value={value} kind="pct1" />;

function Bar({ width, tone, opacity }: { width: number; tone: "up" | "warn" | "accent"; opacity?: number }) {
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
      <p className="muted">{uptime && record.firstAnswerAt ? `since ${formatDate(record.firstAnswerAt)} · ${uptime.elapsedHours} h` : "no anchored answers yet"}</p>
      <p>
        <ProofLink href={record.hcsAnswersTopicUrl}>HCS topic</ProofLink>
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
      <div className="legend-row mono">
        <span className="status agreed" />
        <span>
          <Linked href={record.agreedExamples[0]?.hcsMirrorMessageUrl}>
            <CountUp value={record.agreedCount} kind="int" />
          </Linked>{" "}
          agreed · {percent(record.agreedRate)}
        </span>
      </div>
      <div className="legend-row mono">
        <span className="status disputed" />
        <span>
          <Linked href={record.disputedExamples[0]?.hcsMirrorMessageUrl}>
            <CountUp value={record.disputedCount} kind="int" />
          </Linked>{" "}
          disputed · {percent(record.disputedRate)}
        </span>
      </div>
    </div>
  );
}

function OutliersBlock({ record }: { record: NetworkTrackRecord }) {
  const barWidths = scaleToMax(record.outliersBySource.map((entry) => (entry.samplesSeen === 0 ? 0 : entry.outliersCaught / entry.samplesSeen)));
  return (
    <div className="tr-block">
      <p className="micro">Outliers caught per source</p>
      <p className="mono">
        <CountUp value={record.totalOutliersCaught} kind="int" /> outliers ·{" "}
        <CountUp value={record.totalSourceFailuresCaught} kind="int" /> source failures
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
                <Linked href={entry.examples[0]?.hcsMirrorMessageUrl}>{entry.outliersCaught}</Linked> / {entry.samplesSeen}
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
                <span className="mono">{split.bucket}</span>
                <span className="mono">
                  <Linked href={split.examples[0]?.hcsMirrorMessageUrl}>{percent(split.share)}</Linked>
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
