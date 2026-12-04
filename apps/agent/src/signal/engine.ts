import {
  type ClassifierVote,
  type FailedSignalSource,
  type HeadlineFeedResult,
  STANCES,
  type SignalEvaluation,
  type SignalHeadline,
  type SignalStance,
  type SupportedSignalAsset,
} from "./types.js";

const MIN_VOTES = 2;
const MIN_AGREEING_VOTES = 2;

export class InsufficientClassifiersError extends Error {}
export class InsufficientHeadlinesError extends Error {}

export type SignalQuorumInput = {
  asset: SupportedSignalAsset;
  headlines: SignalHeadline[];
  feeds: HeadlineFeedResult[];
  failedFeeds?: FailedSignalSource[];
  votes: ClassifierVote[];
  failedClassifiers?: FailedSignalSource[];
  evaluatedAt?: string;
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

function confidenceFor(
  votes: ClassifierVote[],
  stance: SignalStance,
  agreementCount: number,
): Pick<SignalEvaluation, "confidence" | "confidenceSource"> {
  const jev = votes.find((vote) => vote.provider === "typesafe");
  const probability = jev?.probabilities?.[stance] ?? jev?.probability ?? null;
  if (probability !== null) return { confidence: clamp01(probability), confidenceSource: "jev" };
  return { confidence: agreementCount / votes.length, confidenceSource: "vote_ratio" };
}

export function evaluateSignalQuorum(input: SignalQuorumInput): SignalEvaluation {
  if (input.headlines.length === 0) throw new InsufficientHeadlinesError("No headlines available");
  if (input.votes.length < MIN_VOTES) throw new InsufficientClassifiersError("Need at least 2 classifier votes");

  const tally = new Map<SignalStance, number>(STANCES.map((stance) => [stance, 0]));
  for (const vote of input.votes) tally.set(vote.stance, (tally.get(vote.stance) ?? 0) + 1);

  const [leader, maxCount] = STANCES.map((stance) => [stance, tally.get(stance) ?? 0] as const).reduce((best, entry) =>
    entry[1] > best[1] ? entry : best,
  );
  const agreed = maxCount >= MIN_AGREEING_VOTES;
  const stance: SignalStance = agreed ? leader : "neutral";

  return {
    asset: input.asset,
    stance,
    status: agreed ? "AGREED" : "DISPUTED",
    ...confidenceFor(input.votes, stance, maxCount),
    agreementCount: maxCount,
    totalVotes: input.votes.length,
    headlines: input.headlines,
    feeds: input.feeds,
    failedFeeds: input.failedFeeds ?? [],
    votes: input.votes,
    failedClassifiers: input.failedClassifiers ?? [],
    evaluatedAt: input.evaluatedAt ?? new Date().toISOString(),
  };
}
