import type { QuorumEvaluation } from "../quorum/types.js";
import type { SignalEvaluation, SignalStance } from "../signal/types.js";

export type RiskLevel = "low" | "medium" | "high";

export type RiskSentiment = {
  stance: SignalStance;
  status: "AGREED" | "DISPUTED";
  confidence: number;
  confidenceSource: string;
};

export type RiskEvaluation = {
  asset: "BTC";
  pair: "BTC-USD";
  riskLevel: RiskLevel;
  status: "AGREED" | "DISPUTED";
  price: number;
  spreadPct: number;
  priceStatus: "AGREED" | "DISPUTED";
  sources: QuorumEvaluation["sources"];
  sentiment: RiskSentiment | null;
  reasons: string[];
  evaluatedAt: string;
};

export const HIGH_SPREAD_PCT = 0.01;
export const MEDIUM_SPREAD_PCT = 0.004;

const pct = (value: number): string => `${(value * 100).toFixed(2)}%`;

function toSentiment(signal: SignalEvaluation | null): RiskSentiment | null {
  if (!signal) return null;
  return {
    stance: signal.stance,
    status: signal.status,
    confidence: signal.confidence,
    confidenceSource: signal.confidenceSource,
  };
}

export function evaluateBtcRisk(price: QuorumEvaluation, signal: SignalEvaluation | null): RiskEvaluation {
  const sentiment = toSentiment(signal);
  const reasons: string[] = [];
  let riskLevel: RiskLevel = "low";

  if (price.status === "DISPUTED" || price.spreadPct >= HIGH_SPREAD_PCT) {
    riskLevel = "high";
    if (price.status === "DISPUTED") reasons.push("sources disagree on the BTC-USD price");
    if (price.spreadPct >= HIGH_SPREAD_PCT) reasons.push(`price spread ${pct(price.spreadPct)} is at least ${pct(HIGH_SPREAD_PCT)}`);
  } else {
    if (sentiment?.stance === "bearish" && sentiment.status === "AGREED") reasons.push("news sentiment is agreed bearish");
    if (price.spreadPct >= MEDIUM_SPREAD_PCT) reasons.push(`price spread ${pct(price.spreadPct)} is at least ${pct(MEDIUM_SPREAD_PCT)}`);
    if (reasons.length > 0) riskLevel = "medium";
  }
  if (reasons.length === 0) reasons.push("sources agree tightly and sentiment is not bearish");
  if (sentiment === null) reasons.push("no sentiment signal was available");

  return {
    asset: "BTC",
    pair: "BTC-USD",
    riskLevel,
    status: price.status,
    price: price.price,
    spreadPct: price.spreadPct,
    priceStatus: price.status,
    sources: price.sources,
    sentiment,
    reasons,
    evaluatedAt: price.evaluatedAt,
  };
}
