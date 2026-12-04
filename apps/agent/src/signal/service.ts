import type { HeadlineClassifier } from "./classifiers/types.js";
import { InsufficientHeadlinesError, evaluateSignalQuorum } from "./engine.js";
import { fetchHeadlineFeeds } from "./feeds.js";
import type {
  ClassifierVote,
  FailedSignalSource,
  SignalEvaluation,
  SupportedSignalAsset,
} from "./types.js";

const DEFAULT_TTL_MS = 30_000;

export type SignalService = { getEvaluation(asset: SupportedSignalAsset): Promise<SignalEvaluation> };

export type SignalServiceDeps = {
  fetchFeeds?: typeof fetchHeadlineFeeds;
  classifiers: HeadlineClassifier[];
  ttlMs?: number;
  now?: () => number;
};

export function createSignalService(deps: SignalServiceDeps): SignalService {
  const fetchFeeds = deps.fetchFeeds ?? fetchHeadlineFeeds;
  const ttlMs = deps.ttlMs ?? DEFAULT_TTL_MS;
  const now = deps.now ?? Date.now;
  const cache = new Map<SupportedSignalAsset, { expiresAt: number; evaluation: Promise<SignalEvaluation> }>();

  async function evaluate(asset: SupportedSignalAsset): Promise<SignalEvaluation> {
    const { headlines, feeds, failedFeeds } = await fetchFeeds(asset);
    if (headlines.length === 0) throw new InsufficientHeadlinesError("No headlines available");
    const results = await Promise.all(deps.classifiers.map((classifier) => classifier.classify({ asset, headlines })));
    const votes: ClassifierVote[] = [];
    const failedClassifiers: FailedSignalSource[] = [];
    for (const result of results) {
      if ("error" in result) failedClassifiers.push(result);
      else votes.push(result);
    }
    return evaluateSignalQuorum({ asset, headlines, feeds, failedFeeds, votes, failedClassifiers });
  }

  return {
    getEvaluation(asset) {
      const cached = cache.get(asset);
      if (cached && cached.expiresAt > now()) return cached.evaluation;
      const evaluation = evaluate(asset);
      cache.set(asset, { expiresAt: now() + ttlMs, evaluation });
      evaluation.catch(() => cache.delete(asset));
      return evaluation;
    },
  };
}
