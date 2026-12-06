import { describe, expect, it } from "vitest";
import type { StoredReceipt } from "../storage/receipts-db.js";
import { computeNetworkTrackRecord } from "./service.js";

const MIRROR = "https://testnet.mirrornode.hedera.com";
const BASE = "https://vouch.test";

let counter = 0;
function receipt(overrides: Partial<StoredReceipt> & { payload?: object; seq?: number | null; hour?: number }): StoredReceipt {
  counter += 1;
  const seq = overrides.seq === undefined ? counter : overrides.seq;
  const hour = String(overrides.hour ?? 10).padStart(2, "0");
  return {
    id: `r${counter}`,
    endpoint: "/v1/price",
    query: "HBAR-USDC",
    status: "AGREED",
    price: 0.05,
    payloadJson: JSON.stringify(overrides.payload ?? { sources: [], failedSources: [] }),
    payloadHash: "0xh",
    signature: "0xs",
    signerAddress: "0xa",
    chain: "hedera:testnet",
    hcs: seq === null ? null : { topicId: "0.0.2001", sequenceNumber: seq, transactionId: `0.0.1@${1796000000 + counter}.000000001` },
    payment: null,
    createdAt: overrides.createdAt ?? `2026-12-05T${hour}:00:${String(counter % 60).padStart(2, "0")}.000Z`,
    ...overrides,
  } as StoredReceipt;
}

const sources = (items: [string, number, boolean, number][]) => ({
  sources: items.map(([source, value, outlier, deviationPct]) => ({ source, value, outlier, deviationPct })),
  failedSources: [],
});

const compute = (receipts: StoredReceipt[], nowMs = Date.parse("2026-12-05T14:00:00.000Z")) =>
  computeNetworkTrackRecord({ network: "hedera:testnet", hcsAnswersTopicId: "0.0.2001", mirrorUrl: MIRROR, publicBaseUrl: BASE, receipts, nowMs });

describe("computeNetworkTrackRecord", () => {
  it("returns an empty record for no anchored receipts and ignores unanchored rows", () => {
    const empty = compute([receipt({ seq: null }), receipt({ seq: null, status: "DISPUTED" })]);
    expect(empty).toMatchObject({
      totalAnswers: 0,
      agreedRate: null,
      disputedRate: null,
      firstHcsSequence: null,
      uptimeSinceLaunch: null,
      outliersBySource: [],
      signalVoteSplits: [],
      hcsAnswersTopicId: "0.0.2001",
      hcsAnswersTopicUrl: "https://hashscan.io/testnet/topic/0.0.2001",
      hcsMirrorMessagesUrl: `${MIRROR}/api/v1/topics/0.0.2001/messages`,
    });
  });

  it("counts agreed and disputed answers with rates and newest-first examples", () => {
    const rows = [
      receipt({ seq: 1, createdAt: "2026-12-05T09:00:00.000Z" }),
      receipt({ seq: 2, createdAt: "2026-12-05T10:00:00.000Z", status: "DISPUTED" }),
      receipt({ seq: 3, createdAt: "2026-12-05T11:00:00.000Z" }),
      receipt({ seq: 4, createdAt: "2026-12-05T12:00:00.000Z" }),
      receipt({ seq: 5, createdAt: "2026-12-05T13:00:00.000Z" }),
      receipt({ seq: null }),
    ];
    const record = compute(rows);
    expect(record).toMatchObject({ totalAnswers: 5, agreedCount: 4, disputedCount: 1, agreedRate: 0.8, disputedRate: 0.2 });
    expect(record.agreedExamples.map((e) => e.hcsSequenceNumber)).toEqual([5, 4, 3]);
    expect(record.disputedExamples).toHaveLength(1);
    const first = record.disputedExamples[0];
    expect(first).toMatchObject({
      status: "DISPUTED",
      hcsSequenceNumber: 2,
      hcsMirrorMessageUrl: `${MIRROR}/api/v1/topics/0.0.2001/messages/2`,
    });
    expect(first?.receiptUrl).toBe(`${BASE}/v1/receipt/${first?.receiptId}`);
    expect(first?.hcsHashScanTxUrl).toMatch(/^https:\/\/hashscan\.io\/testnet\/transaction\//);
  });

  it("tallies outliers and failures per source with example receipts and sorts them", () => {
    const rows = [
      receipt({ seq: 1, payload: { ...sources([["kraken", 0.06, true, 0.2], ["okx", 0.05, false, 0]]), failedSources: [{ source: "saucerswap" }] } }),
      receipt({ seq: 2, payload: { ...sources([["kraken", 0.07, true, 0.4], ["okx", 0.05, false, 0]]), failedSources: ["saucerswap", "oracle7"] } }),
      receipt({ seq: 3, payload: sources([["okx", 0.09, true, 0.8], ["kraken", 0.05, false, 0]]) }),
      receipt({ seq: 4, payload: sources([["kraken", 0.05, false, 0]]) }),
    ];
    const record = compute(rows);
    expect(record.totalOutliersCaught).toBe(3);
    expect(record.totalSourceFailuresCaught).toBe(3);
    expect(record.outliersBySource.map((s) => s.source)).toEqual(["kraken", "okx", "saucerswap", "oracle7"]);
    const kraken = record.outliersBySource[0];
    expect(kraken).toMatchObject({ samplesSeen: 4, outliersCaught: 2, outlierRate: 0.5, failuresCaught: 0 });
    expect(kraken?.examples.map((e) => e.hcsSequenceNumber)).toEqual([2, 1]);
    expect(kraken?.examples[0]).toMatchObject({ value: 0.07, deviationPct: 0.4, medianPrice: 0.05 });
    expect(record.outliersBySource.find((s) => s.source === "saucerswap")).toMatchObject({ outliersCaught: 0, failuresCaught: 2 });
  });

  it("buckets signal answers by classifier agreement in canonical order", () => {
    const signal = (a: number, t: number, seq: number) =>
      receipt({ seq, endpoint: "/v1/signal", query: "HBAR", payload: { agreementCount: a, totalVotes: t, stance: "neutral" } });
    const record = compute([signal(3, 3, 1), signal(2, 3, 2), signal(2, 3, 3), signal(2, 2, 4), signal(1, 2, 5), signal(1, 3, 6), receipt({ seq: 7 })]);
    expect(record.signalAnswers).toBe(6);
    expect(record.priceAnswers).toBe(1);
    expect(record.signalVoteSplits.map((s) => [s.bucket, s.count])).toEqual([["3/3", 1], ["2/3", 2], ["2/2", 1], ["1/2", 1], ["other", 1]]);
    const majority = record.signalVoteSplits[1];
    expect(majority?.share).toBeCloseTo(2 / 6);
    expect(majority?.examples.map((e) => e.hcsSequenceNumber)).toEqual([3, 2]);
  });

  it("omits empty vote buckets", () => {
    const record = compute([receipt({ seq: 1, endpoint: "/v1/signal", payload: { agreementCount: 3, totalVotes: 3 } })]);
    expect(record.signalVoteSplits.map((s) => s.bucket)).toEqual(["3/3"]);
  });

  it("computes uptime since launch from anchored answers", () => {
    const record = compute([
      receipt({ seq: 10, createdAt: "2026-12-05T08:05:00.000Z" }),
      receipt({ seq: 11, createdAt: "2026-12-05T08:50:00.000Z" }),
      receipt({ seq: 12, createdAt: "2026-12-05T11:00:00.000Z" }),
      receipt({ seq: null, createdAt: "2026-12-05T13:00:00.000Z" }),
    ]);
    expect(record.firstHcsSequence).toBe(10);
    expect(record.lastHcsSequence).toBe(12);
    expect(record.firstAnswerAt).toBe("2026-12-05T08:05:00.000Z");
    expect(record.lastAnswerAt).toBe("2026-12-05T11:00:00.000Z");
    expect(record.firstAnswerHcsUrl).toBe(`${MIRROR}/api/v1/topics/0.0.2001/messages/10`);
    expect(record.lastAnswerHcsUrl).toBe(`${MIRROR}/api/v1/topics/0.0.2001/messages/12`);
    expect(record.uptimeSinceLaunch).toMatchObject({
      launchedAt: "2026-12-05T08:05:00.000Z",
      elapsedHours: 5.9,
      activeHours: 2,
      hcsSequenceRange: "#10-#12",
      hcsTopicUrl: "https://hashscan.io/testnet/topic/0.0.2001",
    });
  });

  it("survives malformed payloads", () => {
    const bad = receipt({ seq: 1 });
    bad.payloadJson = "{nope";
    expect(compute([bad])).toMatchObject({ totalAnswers: 1, outliersBySource: [] });
  });
});
