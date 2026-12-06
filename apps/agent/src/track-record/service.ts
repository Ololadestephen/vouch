import { type HederaNetwork, hashScanTopicUrl, hashScanTxUrl, mirrorTopicMessageUrl } from "../chains/hedera/client.js";
import type { StoredReceipt } from "../storage/receipts-db.js";
import { tryParseJson } from "../util/json.js";

export type TrackRecordExample = {
  receiptId: string;
  endpoint: string;
  query: string;
  status: "AGREED" | "DISPUTED";
  createdAt: string;
  receiptUrl: string;
  hcsSequenceNumber: number;
  hcsTransactionId: string;
  hcsHashScanTxUrl: string;
  hcsMirrorMessageUrl: string;
  deviationPct?: number;
  value?: number;
  medianPrice?: number;
};

export type SourceTrackRecord = {
  source: string;
  samplesSeen: number;
  outliersCaught: number;
  outlierRate: number | null;
  failuresCaught: number;
  examples: TrackRecordExample[];
};

export type VoteSplitBucket = "3/3" | "2/3" | "2/2" | "1/2" | "other";

export type VoteSplit = { bucket: VoteSplitBucket; label: string; count: number; share: number; examples: TrackRecordExample[] };

export type NetworkTrackRecord = {
  network: HederaNetwork;
  hcsAnswersTopicId: string;
  hcsAnswersTopicUrl: string;
  hcsMirrorMessagesUrl: string;
  totalAnswers: number;
  priceAnswers: number;
  signalAnswers: number;
  agreedCount: number;
  disputedCount: number;
  agreedRate: number | null;
  disputedRate: number | null;
  agreedExamples: TrackRecordExample[];
  disputedExamples: TrackRecordExample[];
  totalOutliersCaught: number;
  totalSourceFailuresCaught: number;
  outliersBySource: SourceTrackRecord[];
  signalVoteSplits: VoteSplit[];
  firstHcsSequence: number | null;
  lastHcsSequence: number | null;
  firstAnswerAt: string | null;
  lastAnswerAt: string | null;
  firstAnswerHcsUrl: string | null;
  lastAnswerHcsUrl: string | null;
  uptimeSinceLaunch: {
    launchedAt: string;
    elapsedHours: number;
    activeHours: number;
    hcsSequenceRange: string;
    hcsTopicUrl: string;
  } | null;
};

export type TrackRecordResponse = {
  generatedAt: string;
  testnet: NetworkTrackRecord;
  mainnet: NetworkTrackRecord | null;
};

type Anchored = StoredReceipt & { hcs: NonNullable<StoredReceipt["hcs"]> };

type Payload = {
  sources?: { source?: string; value?: number; outlier?: boolean; deviationPct?: number }[];
  failedSources?: ({ source?: string } | string)[];
  agreementCount?: number;
  totalVotes?: number;
};

const EXAMPLE_LIMIT = 3;
const MS_PER_HOUR = 3_600_000;
const HOUR_PREFIX_LENGTH = 13;
const BUCKETS: { bucket: VoteSplitBucket; label: string }[] = [
  { bucket: "3/3", label: "Unanimous (3 of 3)" },
  { bucket: "2/3", label: "Majority (2 of 3, one dissent)" },
  { bucket: "2/2", label: "Unanimous (2 of 2, one classifier unavailable)" },
  { bucket: "1/2", label: "Split (1 of 2, disputed)" },
  { bucket: "other", label: "Other split" },
];

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const newestFirst = (a: StoredReceipt, b: StoredReceipt): number => compare(b.createdAt, a.createdAt);
const isAnchored = (receipt: StoredReceipt): receipt is Anchored => receipt.hcs !== null;
const rate = (part: number, whole: number): number | null => (whole === 0 ? null : part / whole);

function bucketOf(payload: Payload): VoteSplitBucket {
  const key = `${payload.agreementCount}/${payload.totalVotes}`;
  return BUCKETS.some((entry) => entry.bucket === key) ? (key as VoteSplitBucket) : "other";
}

function failedSourceName(entry: { source?: string } | string): string | undefined {
  return typeof entry === "string" ? entry : entry.source;
}

export function computeNetworkTrackRecord(input: {
  network: HederaNetwork;
  hcsAnswersTopicId: string;
  mirrorUrl: string;
  publicBaseUrl: string;
  receipts: StoredReceipt[];
  nowMs?: number;
}): NetworkTrackRecord {
  const { network, hcsAnswersTopicId, mirrorUrl, publicBaseUrl } = input;
  const nowMs = input.nowMs ?? Date.now();
  const anchored = input.receipts.filter(isAnchored).sort(newestFirst);

  const example = (receipt: Anchored, extra: Partial<TrackRecordExample> = {}): TrackRecordExample => ({
    receiptId: receipt.id,
    endpoint: receipt.endpoint,
    query: receipt.query,
    status: receipt.status,
    createdAt: receipt.createdAt,
    receiptUrl: `${publicBaseUrl}/v1/receipt/${receipt.id}`,
    hcsSequenceNumber: receipt.hcs.sequenceNumber,
    hcsTransactionId: receipt.hcs.transactionId,
    hcsHashScanTxUrl: hashScanTxUrl(receipt.hcs.transactionId, network),
    hcsMirrorMessageUrl: mirrorTopicMessageUrl(mirrorUrl, receipt.hcs.topicId, receipt.hcs.sequenceNumber),
    ...extra,
  });

  const sources = new Map<string, SourceTrackRecord>();
  const sourceEntry = (name: string): SourceTrackRecord => {
    let entry = sources.get(name);
    if (!entry) {
      entry = { source: name, samplesSeen: 0, outliersCaught: 0, outlierRate: null, failuresCaught: 0, examples: [] };
      sources.set(name, entry);
    }
    return entry;
  };
  const splits = new Map<VoteSplitBucket, { count: number; examples: TrackRecordExample[] }>();

  for (const receipt of anchored) {
    const payload = (tryParseJson(receipt.payloadJson) ?? {}) as Payload;
    if (receipt.endpoint === "/v1/price") {
      for (const item of payload.sources ?? []) {
        if (!item.source) continue;
        const entry = sourceEntry(item.source);
        entry.samplesSeen += 1;
        if (item.outlier) {
          entry.outliersCaught += 1;
          if (entry.examples.length < EXAMPLE_LIMIT) {
            entry.examples.push(example(receipt, { deviationPct: item.deviationPct, value: item.value, medianPrice: receipt.price }));
          }
        }
      }
      for (const failed of payload.failedSources ?? []) {
        const name = failedSourceName(failed);
        if (name) sourceEntry(name).failuresCaught += 1;
      }
    } else if (receipt.endpoint === "/v1/signal") {
      const bucket = bucketOf(payload);
      const split = splits.get(bucket) ?? { count: 0, examples: [] };
      split.count += 1;
      if (split.examples.length < EXAMPLE_LIMIT) split.examples.push(example(receipt));
      splits.set(bucket, split);
    }
  }

  const outliersBySource = [...sources.values()]
    .map((entry) => ({ ...entry, outlierRate: rate(entry.outliersCaught, entry.samplesSeen) }))
    .filter((entry) => entry.outliersCaught > 0 || entry.failuresCaught > 0)
    .sort((a, b) => b.outliersCaught - a.outliersCaught || b.failuresCaught - a.failuresCaught || compare(a.source, b.source));

  const signalAnswers = anchored.filter((receipt) => receipt.endpoint === "/v1/signal").length;
  const signalVoteSplits = BUCKETS.flatMap(({ bucket, label }) => {
    const split = splits.get(bucket);
    return split ? [{ bucket, label, count: split.count, share: split.count / signalAnswers, examples: split.examples }] : [];
  });

  const agreed = anchored.filter((receipt) => receipt.status === "AGREED");
  const disputed = anchored.filter((receipt) => receipt.status === "DISPUTED");
  const sequences = anchored.map((receipt) => receipt.hcs.sequenceNumber);
  const newest = anchored[0];
  const oldest = anchored[anchored.length - 1];
  const activeHours = new Set(anchored.map((receipt) => receipt.createdAt.slice(0, HOUR_PREFIX_LENGTH))).size;
  const minSequence = Math.min(...sequences);
  const maxSequence = Math.max(...sequences);
  const messageUrl = (receipt: Anchored | undefined) =>
    receipt ? mirrorTopicMessageUrl(mirrorUrl, receipt.hcs.topicId, receipt.hcs.sequenceNumber) : null;

  return {
    network,
    hcsAnswersTopicId,
    hcsAnswersTopicUrl: hashScanTopicUrl(hcsAnswersTopicId, network),
    hcsMirrorMessagesUrl: `${mirrorUrl}/api/v1/topics/${hcsAnswersTopicId}/messages`,
    totalAnswers: anchored.length,
    priceAnswers: anchored.length - signalAnswers,
    signalAnswers,
    agreedCount: agreed.length,
    disputedCount: disputed.length,
    agreedRate: rate(agreed.length, anchored.length),
    disputedRate: rate(disputed.length, anchored.length),
    agreedExamples: agreed.slice(0, EXAMPLE_LIMIT).map((receipt) => example(receipt)),
    disputedExamples: disputed.slice(0, EXAMPLE_LIMIT).map((receipt) => example(receipt)),
    totalOutliersCaught: outliersBySource.reduce((sum, entry) => sum + entry.outliersCaught, 0),
    totalSourceFailuresCaught: outliersBySource.reduce((sum, entry) => sum + entry.failuresCaught, 0),
    outliersBySource,
    signalVoteSplits,
    firstHcsSequence: anchored.length ? minSequence : null,
    lastHcsSequence: anchored.length ? maxSequence : null,
    firstAnswerAt: oldest?.createdAt ?? null,
    lastAnswerAt: newest?.createdAt ?? null,
    firstAnswerHcsUrl: messageUrl(oldest),
    lastAnswerHcsUrl: messageUrl(newest),
    uptimeSinceLaunch: oldest
      ? {
          launchedAt: oldest.createdAt,
          elapsedHours: Math.round(((nowMs - Date.parse(oldest.createdAt)) / MS_PER_HOUR) * 10) / 10,
          activeHours,
          hcsSequenceRange: `#${minSequence}-#${maxSequence}`,
          hcsTopicUrl: hashScanTopicUrl(hcsAnswersTopicId, network),
        }
      : null,
  };
}
