import { describe, expect, it } from "vitest";
import type { SeriesPoint } from "./books-types";
import { chartGeometry } from "./chart";

const point = (timestamp: string, outside: number, total: number, costs: number): SeriesPoint => ({
  timestamp,
  outsideRevenueUsd: outside,
  totalRevenueUsd: total,
  costsUsd: costs,
  netOutsideProfitUsd: outside - costs,
});

describe("chartGeometry", () => {
  it("needs two points", () => {
    expect(chartGeometry([point("2026-12-04T00:00:00Z", 0, 0, 0)])).toBeNull();
  });

  it("normalizes time to x and the largest value to the top", () => {
    const geometry = chartGeometry([
      point("2026-12-04T00:00:00Z", 0, 0, 0),
      point("2026-12-05T00:00:00Z", 0.5, 1, 0.1),
      point("2026-12-06T00:00:00Z", 1, 1, 0.2),
    ]);
    expect(geometry?.outside).toBe("0.00,100.00 50.00,50.00 100.00,0.00");
    expect(geometry?.costs.split(" ")[2]).toBe("100.00,80.00");
    expect(geometry?.ticks.map((tick) => tick.y)).toEqual([100, 75, 50, 25, 0]);
    expect(geometry?.ticks[4]?.value).toBe(1);
    expect(geometry?.netPositive).toBe(true);
  });

  it("only draws the builder line when builder revenue exists", () => {
    const outsideOnly = chartGeometry([point("2026-12-04T00:00:00Z", 0, 0, 0), point("2026-12-05T00:00:00Z", 1, 1, 0)]);
    expect(outsideOnly?.builder).toBeNull();
    const withBuilder = chartGeometry([point("2026-12-04T00:00:00Z", 0, 0, 0), point("2026-12-05T00:00:00Z", 1, 2, 0)]);
    expect(withBuilder?.builder).not.toBeNull();
  });

  it("flags a negative net and survives identical timestamps", () => {
    const geometry = chartGeometry([point("2026-12-04T00:00:00Z", 0, 0, 0), point("2026-12-04T00:00:00Z", 0.1, 0.1, 0.5)]);
    expect(geometry?.netPositive).toBe(false);
    expect(geometry?.outside).not.toContain("NaN");
  });
});
