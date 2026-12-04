import type { QuorumEvaluation } from "./types.js";

const DEFAULT_TTL_MS = 15_000;

export class QuorumQuoteCache {
  private readonly entries = new Map<string, { expiresAt: number; evaluation: Promise<QuorumEvaluation> }>();

  constructor(
    private readonly ttlMs = DEFAULT_TTL_MS,
    private readonly now: () => number = Date.now,
  ) {}

  getOrCompute(key: string, compute: () => Promise<QuorumEvaluation>): Promise<QuorumEvaluation> {
    const cached = this.entries.get(key);
    if (cached && cached.expiresAt > this.now()) return cached.evaluation;
    const evaluation = compute();
    this.entries.set(key, { expiresAt: this.now() + this.ttlMs, evaluation });
    evaluation.catch(() => this.entries.delete(key));
    return evaluation;
  }
}
