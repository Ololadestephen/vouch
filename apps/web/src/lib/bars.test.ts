import { describe, expect, it } from "vitest";
import { ratioWidth, scaleToMax, segmentOpacity, stackWidths } from "./bars";

describe("bar shares", () => {
  it("computes a clamped ratio", () => {
    expect(ratioWidth(7, 92)).toBeCloseTo(7.609, 2);
    expect(ratioWidth(5, 0)).toBe(0);
    expect(ratioWidth(9, 3)).toBe(100);
    expect(ratioWidth(-1, 3)).toBe(0);
  });

  it("stacks counts to 100 percent", () => {
    const widths = stackWidths([35, 16, 5, 2]);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeCloseTo(100);
    expect(widths[0]).toBeCloseTo(60.345, 2);
  });

  it("returns zeros for an empty stack", () => {
    expect(stackWidths([0, 0])).toEqual([0, 0]);
    expect(stackWidths([])).toEqual([]);
  });

  it("steps segment opacity down and floors it", () => {
    expect([0, 1, 2, 3, 9].map(segmentOpacity)).toEqual([1, 0.6, 0.35, 0.2, 0.2]);
  });

  it("scales rates so the largest fills the track", () => {
    expect(scaleToMax([2 / 76, 2 / 87, 1 / 73, 0])).toEqual([100, expect.closeTo(87.36, 1), expect.closeTo(52.05, 1), 0]);
    expect(scaleToMax([0, 0])).toEqual([0, 0]);
    expect(scaleToMax([])).toEqual([]);
  });
});
