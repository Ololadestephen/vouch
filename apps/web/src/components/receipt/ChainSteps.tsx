import { formatPrice, shortHash } from "../../lib/api";
import type { ReceiptDetail } from "../../lib/receipt-types";
import { sourceDots } from "../../lib/source-dots";
import type { ChainStep } from "./ProofChain";

const percent = (fraction: number): string => `${(fraction * 100).toFixed(3)}%`;

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function sourcesStep(receipt: ReceiptDetail): ChainStep {
  if (receipt.endpoint === "/v1/signal") {
    return {
      label: "Sources",
      body: (
        <>
          {plural(receipt.feeds?.length ?? 0, "feed")} · {plural(receipt.headlines?.length ?? 0, "headline")}
        </>
      ),
    };
  }
  const { dots } = sourceDots(receipt);
  const count = (kind: string) => dots.filter((dot) => dot.kind === kind).length;
  return {
    label: "Sources",
    body: (
      <>
        <span className="dots" aria-hidden="true">
          {dots.map((dot, index) => (
            <span key={`${dot.title}-${index}`} className={`dot ${dot.kind}`} title={dot.title} />
          ))}
        </span>
        <span className="mono">
          {count("ok")} in quorum · {plural(count("outlier"), "outlier")} · {count("failed")} failed
        </span>
      </>
    ),
  };
}

function consensusStep(receipt: ReceiptDetail): ChainStep {
  if (receipt.endpoint === "/v1/signal") {
    const confidence = receipt.confidence === undefined ? "" : ` · ${Math.round(receipt.confidence * 100)}%`;
    return {
      label: "Majority",
      body: (
        <span className="mono">
          {receipt.stance} {receipt.agreementCount}/{receipt.totalVotes}
          {confidence}
        </span>
      ),
    };
  }
  return {
    label: "Median",
    body: (
      <span className="mono">
        {receipt.price === undefined ? "n/a" : formatPrice(receipt.price)}
        {receipt.spreadPct === undefined ? "" : ` · spread ${percent(receipt.spreadPct)}`}
        {receipt.tolerancePct === undefined ? "" : ` / tolerance ${percent(receipt.tolerancePct)}`}
      </span>
    ),
  };
}

export function chainSteps(receipt: ReceiptDetail): ChainStep[] {
  const { hcs } = receipt;
  return [
    sourcesStep(receipt),
    consensusStep(receipt),
    {
      label: "Signature",
      body: (
        <span className="mono">
          {shortHash(receipt.signerAddress)} · {shortHash(receipt.payloadHash)}
        </span>
      ),
    },
    {
      label: "HCS message",
      body: hcs ? (
        <a href={hcs.hashScanTopicUrl} className="proof-chip">
          {hcs.topicId} #{hcs.sequenceNumber}
        </a>
      ) : (
        "not anchored"
      ),
    },
  ];
}
