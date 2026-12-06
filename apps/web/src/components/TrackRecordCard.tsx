"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDate } from "../lib/api";
import type { NetworkTrackRecord, TrackRecordExample, TrackRecordResponse } from "../lib/track-record-types";

const percent = (value: number | null): string => (value === null ? "n/a" : `${(value * 100).toFixed(1)}%`);

function Proofs({ examples }: { examples: TrackRecordExample[] }) {
  if (examples.length === 0) return <span className="muted">none yet</span>;
  return (
    <>
      {examples.map((example) => (
        <span key={example.receiptId} className="proof-pair">
          <Link href={`/receipts/${example.receiptId}`}>receipt</Link>{" "}
          <a href={example.hcsMirrorMessageUrl}>HCS #{example.hcsSequenceNumber}</a>{" "}
        </span>
      ))}
    </>
  );
}

function Tile({ label, value, note, children }: { label: string; value: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="kpi">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {note ? <div className="note">{note}</div> : null}
      <div className="note">{children}</div>
    </div>
  );
}

function Tiles({ record }: { record: NetworkTrackRecord }) {
  const outlier = record.outliersBySource.find((entry) => entry.examples.length > 0)?.examples[0];
  const uptime = record.uptimeSinceLaunch;
  return (
    <div className="kpis compact">
      <Tile
        label="HCS answers"
        value={String(record.totalAnswers)}
        note={`${record.priceAnswers} price · ${record.signalAnswers} signal`}
      >
        <a href={record.hcsAnswersTopicUrl}>topic {record.hcsAnswersTopicId}</a> · {uptime?.hcsSequenceRange ?? "no messages yet"}
      </Tile>
      <Tile
        label="Agreed vs disputed"
        value={`${percent(record.agreedRate)} / ${percent(record.disputedRate)}`}
        note={`${record.agreedCount} agreed · ${record.disputedCount} disputed`}
      >
        <Proofs examples={[...record.agreedExamples.slice(0, 1), ...record.disputedExamples.slice(0, 1)]} />
      </Tile>
      <Tile
        label="Outliers caught"
        value={String(record.totalOutliersCaught)}
        note={`${record.totalSourceFailuresCaught} source failures caught`}
      >
        {outlier ? <Proofs examples={[outlier]} /> : <a href={record.hcsAnswersTopicUrl}>topic {record.hcsAnswersTopicId}</a>}
      </Tile>
      <Tile
        label="Uptime since launch"
        value={uptime ? `${uptime.elapsedHours} h` : "n/a"}
        note={uptime ? `${uptime.activeHours} active UTC hours` : undefined}
      >
        {record.firstAnswerHcsUrl && record.lastAnswerHcsUrl ? (
          <>
            <a href={record.firstAnswerHcsUrl}>first #{record.firstHcsSequence}</a> · <a href={record.lastAnswerHcsUrl}>latest #{record.lastHcsSequence}</a>
            {record.firstAnswerAt ? ` · since ${formatDate(record.firstAnswerAt)}` : ""}
          </>
        ) : (
          "no anchored answers yet"
        )}
      </Tile>
    </div>
  );
}

function SourceTable({ record }: { record: NetworkTrackRecord }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Source</th>
            <th className="num">Outliers / seen</th>
            <th className="num">Failures</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          {record.outliersBySource.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                No outliers or failures recorded yet
              </td>
            </tr>
          ) : (
            record.outliersBySource.map((entry) => (
              <tr key={entry.source}>
                <td className="mono">{entry.source}</td>
                <td className="num">
                  {entry.outliersCaught} / {entry.samplesSeen}
                </td>
                <td className="num">{entry.failuresCaught}</td>
                <td>
                  <Proofs examples={entry.examples} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function SplitTable({ record }: { record: NetworkTrackRecord }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Split</th>
            <th className="num">Count</th>
            <th className="num">Share</th>
            <th>Proof</th>
          </tr>
        </thead>
        <tbody>
          {record.signalVoteSplits.length === 0 ? (
            <tr>
              <td colSpan={4} className="muted">
                No signal answers yet
              </td>
            </tr>
          ) : (
            record.signalVoteSplits.map((split) => (
              <tr key={split.bucket}>
                <td>
                  <span className="mono">{split.bucket}</span> <span className="muted">{split.label}</span>
                </td>
                <td className="num">{split.count}</td>
                <td className="num">{percent(split.share)}</td>
                <td>
                  <Proofs examples={split.examples} />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export function TrackRecordCard({ trackRecord }: { trackRecord: TrackRecordResponse | null }) {
  const [network, setNetwork] = useState<"testnet" | "mainnet">("testnet");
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
        <>
          <Tiles record={record} />
          <div className="grid12">
            <div className="col-6">
              <h3>Outliers caught per source</h3>
              <SourceTable record={record} />
            </div>
            <div className="col-6">
              <h3>Signal vote splits</h3>
              <SplitTable record={record} />
            </div>
          </div>
        </>
      ) : (
        <p className="muted">The track record is unavailable right now.</p>
      )}
    </section>
  );
}
