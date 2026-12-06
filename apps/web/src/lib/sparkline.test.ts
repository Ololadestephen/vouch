import { describe, expect, it } from "vitest";
import { sparklineGeometry } from "./sparkline";

describe("sparklineGeometry", () => {
  it("needs at least two points", () => {
    expect(sparklineGeometry([])).toBeNull();
    expect(sparklineGeometry([1])).toBeNull();
  });

  it("spans the full width and keeps zero as the baseline", () => {
    const geometry = sparklineGeometry([0, 1, 2], 100, 100);
    expect(geometry?.line.split(" ")[0]).toBe("0.00,96.00");
    expect(geometry?.line.split(" ")[2]).toBe("100.00,4.00");
    expect(geometry?.zeroY).toBe(96);
    expect(geometry?.area.endsWith("100,96 0,96")).toBe(true);
  });

  it("places negative values below the zero baseline", () => {
    const geometry = sparklineGeometry([-1, 0, 1], 100, 100);
    expect(geometry?.zeroY).toBe(50);
    expect(Number(geometry?.line.split(" ")[0]?.split(",")[1])).toBeGreaterThan(50);
  });

  it("does not divide by zero for a flat series", () => {
    expect(sparklineGeometry([0, 0, 0])?.line).not.toContain("NaN");
  });
});
