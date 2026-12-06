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

export type VoteSplit = {
  bucket: "3/3" | "2/3" | "2/2" | "1/2" | "other";
  label: string;
  count: number;
  share: number;
  examples: TrackRecordExample[];
};

export type NetworkTrackRecord = {
  network: "hedera:testnet" | "hedera:mainnet";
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
