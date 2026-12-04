import { describe, expect, it } from "vitest";
import type { QuorumEvaluation } from "../quorum/types.js";
import type { SignalEvaluation } from "../signal/types.js";
import { evaluateBtcRisk } from "./engine.js";

const price = (overrides: Partial<QuorumEvaluation> = {}): QuorumEvaluation => ({
  pair: "BTC-USD",
  price: 100_000,
  status: "AGREED",
  spreadPct: 0.001,
  tolerancePct: 0.005,
  minSources: 3,
  inToleranceCount: 4,
  sources: [],
  failedSources: [],
  evaluatedAt: "2026-12-05T12:00:00.000Z",
  ...overrides,
});

const signal = (stance: SignalEvaluation["stance"], status: SignalEvaluation["status"] = "AGREED"): SignalEvaluation => ({
  asset: "BTC",
  stance,
  status,
  confidence: 0.8,
  confidenceSource: "jev",
  agreementCount: 3,
  totalVotes: 3,
  headlines: [],
  feeds: [],
  failedFeeds: [],
  votes: [],
  failedClassifiers: [],
  evaluatedAt: "2026-12-05T12:00:00.000Z",
});

describe("evaluateBtcRisk", () => {
  it("is low risk with a tight spread and neutral or bullish sentiment", () => {
    for (const stance of ["neutral", "bullish"] as const) {
      const result = evaluateBtcRisk(price(), signal(stance));
      expect(result).toMatchObject({ riskLevel: "low", status: "AGREED", priceStatus: "AGREED", price: 100_000 });
      expect(result.sentiment).toMatchObject({ stance, status: "AGREED", confidence: 0.8, confidenceSource: "jev" });
    }
  });

  it("is medium risk when sentiment is agreed bearish", () => {
    const result = evaluateBtcRisk(price(), signal("bearish"));
    expect(result.riskLevel).toBe("medium");
    expect(result.reasons).toContain("news sentiment is agreed bearish");
  });

  it("does not raise risk for a disputed bearish signal alone", () => {
    expect(evaluateBtcRisk(price(), signal("bearish", "DISPUTED")).riskLevel).toBe("low");
  });

  it("is medium risk at a 0.4% spread and high at 1%", () => {
    expect(evaluateBtcRisk(price({ spreadPct: 0.004 }), signal("neutral")).riskLevel).toBe("medium");
    expect(evaluateBtcRisk(price({ spreadPct: 0.0039 }), signal("neutral")).riskLevel).toBe("low");
    const high = evaluateBtcRisk(price({ spreadPct: 0.01 }), signal("bullish"));
    expect(high.riskLevel).toBe("high");
    expect(high.status).toBe("AGREED");
  });

  it("is high risk and DISPUTED when the price is disputed", () => {
    const result = evaluateBtcRisk(price({ status: "DISPUTED" }), signal("bullish"));
    expect(result).toMatchObject({ riskLevel: "high", status: "DISPUTED", priceStatus: "DISPUTED" });
  });

  it("works without a sentiment signal", () => {
    const calm = evaluateBtcRisk(price(), null);
    expect(calm).toMatchObject({ riskLevel: "low", sentiment: null });
    expect(calm.reasons).toContain("no sentiment signal was available");
    expect(evaluateBtcRisk(price({ spreadPct: 0.02 }), null).riskLevel).toBe("high");
  });
});
