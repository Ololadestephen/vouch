import { describe, expect, it } from "vitest";
import { evaluateAdaptivePrice } from "./adaptive.js";

const decide = (currentPriceAtomic: string, runwayDays: number | null) =>
  evaluateAdaptivePrice({ currentPriceAtomic, runwayDays });

describe("evaluateAdaptivePrice", () => {
  it("raises 20% and pauses paid inputs when runway is under 7 days", () => {
    const decision = decide("5000", 4.2);
    expect(decision).toMatchObject({
      action: "raise",
      changed: true,
      previousPriceAtomic: "5000",
      nextPriceAtomic: "6000",
      pausePaidInputs: true,
      runwayDays: 4.2,
    });
    expect(decision.reason).toBe("Runway fell below 7 days (4.2d): raised base price 20% and paused paid inputs");
  });

  it("lowers 20% and resumes paid inputs when runway exceeds 30 days", () => {
    const decision = decide("5000", 45);
    expect(decision).toMatchObject({ action: "lower", changed: true, nextPriceAtomic: "4000", pausePaidInputs: false });
    expect(decision.reason).toBe("Runway rose above 30 days (45.0d): lowered base price 20% to win volume");
  });

  it("holds between 7 and 30 days inclusive", () => {
    for (const days of [7, 15, 30]) {
      expect(decide("5000", days)).toMatchObject({
        action: "hold",
        changed: false,
        nextPriceAtomic: "5000",
        pausePaidInputs: false,
      });
    }
  });

  it("holds when there is no cost burn yet", () => {
    const decision = decide("5000", null);
    expect(decision).toMatchObject({ action: "hold", changed: false, runwayDays: null, nextPriceAtomic: "5000" });
    expect(decision.reason).toMatch(/No cost burn/);
  });

  it("never lowers below one atomic unit", () => {
    expect(decide("1", 90)).toMatchObject({ nextPriceAtomic: "1", changed: false });
    expect(decide("2", 90).nextPriceAtomic).toBe("2");
  });

  it("always raises by at least one atomic unit", () => {
    expect(decide("1", 1).nextPriceAtomic).toBe("2");
    expect(decide("3", 1).nextPriceAtomic).toBe("4");
    expect(decide("5001", 1).nextPriceAtomic).toBe("6001");
  });
});
