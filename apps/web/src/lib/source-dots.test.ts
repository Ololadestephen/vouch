import { describe, expect, it } from "vitest";
import type { ReceiptRow } from "./api";
import { sourceDots } from "./source-dots";

const base: ReceiptRow = { receiptId: "r", endpoint: "/v1/price", status: "AGREED", createdAt: "2026-12-06T00:00:00.000Z", payment: null };

describe("sourceDots", () => {
  it("maps price sources and failures to dots", () => {
    const { dots, label } = sourceDots({
      ...base,
      sources: [
        { source: "okx", value: 0.05, deviationPct: 0.001, outlier: false },
        { source: "kraken", value: 0.06, deviationPct: 0.2, outlier: true },
        { source: "coinbase", value: 0.05, deviationPct: 0, outlier: false },
      ],
      failedSources: [{ source: "saucerswap" }],
    });
    expect(dots.map((dot) => dot.kind)).toEqual(["ok", "outlier", "ok", "failed"]);
    expect(dots[1]?.title).toBe("kraken: 0.06, deviation 20.000% (outlier)");
    expect(dots[3]?.title).toBe("saucerswap: failed");
    expect(label).toBe("2 in quorum, 1 outliers, 1 failed");
  });

  it("marks signal votes that differ from the receipt stance", () => {
    const { dots, label } = sourceDots({
      ...base,
      endpoint: "/v1/signal",
      stance: "neutral",
      votes: [
        { classifier: "typesafe-jev", stance: "neutral" },
        { classifier: "nearai-a", stance: "bullish" },
        { classifier: "nearai-b", stance: "neutral" },
      ],
      failedClassifiers: [],
    });
    expect(dots.map((dot) => dot.kind)).toEqual(["ok", "outlier", "ok"]);
    expect(dots[1]?.title).toBe("nearai-a: bullish (dissent)");
    expect(label).toBe("2 in agreement, 1 dissenting, 0 failed");
  });

  it("returns no dots when the row carries no source detail", () => {
    expect(sourceDots(base)).toEqual({ dots: [], label: "0 in quorum, 0 outliers, 0 failed" });
  });
});
