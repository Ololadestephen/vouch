import { formatTime, formatUsd } from "../../lib/api";
import type { FeedRow, HeadlineRow, ReceiptDetail } from "../../lib/receipt-types";
import { Disclosure } from "../Disclosure";
import { HashChip } from "../HashChip";

export function VotesTable({ receipt }: { receipt: ReceiptDetail }) {
  const source = receipt.confidenceSource === "jev" ? "TypeSafe Jev probability" : "vote ratio";
  return (
    <section className="card">
      <h2>Classifier votes</h2>
      <p className="muted">
        {receipt.agreementCount} of {receipt.totalVotes} agree on {receipt.stance}; confidence from {source}.
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Classifier</th>
              <th>Model</th>
              <th>Stance</th>
              <th>Reason</th>
              <th className="num">Tokens in / out</th>
              <th className="num">Cost</th>
              <th className="num">Probability</th>
            </tr>
          </thead>
          <tbody>
            {receipt.votes?.map((vote) => (
              <tr key={vote.classifier}>
                <td className="mono">{vote.classifier}</td>
                <td className="mono">{vote.model}</td>
                <td>{vote.stance}</td>
                <td className="wrap-text">{vote.reason}</td>
                <td className="num">
                  {vote.usage.inputTokens} / {vote.usage.outputTokens}
                </td>
                <td className="num">{formatUsd(vote.costUsd)}</td>
                <td className="num">{vote.probability === null ? "n/a" : vote.probability.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Headlines({ headlines, feeds }: { headlines?: HeadlineRow[]; feeds?: FeedRow[] }) {
  return (
    <Disclosure title={`Headlines (${headlines?.length ?? 0})`}>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Feed</th>
              <th>Headline</th>
              <th>Published</th>
              <th>Headline hash</th>
            </tr>
          </thead>
          <tbody>
            {headlines?.map((row) => (
              <tr key={row.headlineHash}>
                <td className="mono">{row.feed}</td>
                <td className="wrap-text">
                  <a href={row.link}>{row.title}</a>
                </td>
                <td>{row.publishedAt ? formatTime(row.publishedAt) : "n/a"}</td>
                <td>
                  <HashChip value={row.headlineHash} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        Feed source hashes:{" "}
        {feeds?.map((feed) => (
          <span key={feed.feed} className="feed-hash">
            {feed.feed} <HashChip value={feed.sourceHash} />
          </span>
        ))}
      </p>
    </Disclosure>
  );
}
