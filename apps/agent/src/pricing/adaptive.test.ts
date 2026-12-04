import { describe, expect, it } from "vitest";
import { evaluateAdaptivePrice } from "./adaptive.js";

const decide = (currentPriceAtomic: string, runwayDays: number | null, outsideSalesInWindow = 1) =>
  evaluateAdaptivePrice({ currentPriceAtomic, runwayDays, outsideSalesInWindow });

describe("evaluateAdaptivePrice", () => {
  it("raises 20% and pauses paid inputs when runway is under 7 days, with or without demand", () => {
    for (const sales of [0, 3]) {
      const decision = decide("5000", 4.2, sales);
      expect(decision).toMatchObject({
        action: "raise",
        changed: true,
        previousPriceAtomic: "5000",
        nextPriceAtomic: "6000",
        pausePaidInputs: true,
        runwayDays: 4.2,
      });
    }
    expect(decide("5000", 4.2).reason).toBe("Runway fell below 7 days (4.2d): raised base price 20% and paused paid inputs");
  });

  it("holds when runway exceeds 30 days but there is no outside demand", () => {
    expect(decide("5000", 45, 0)).toMatchObject({
      action: "hold",
      changed: false,
      nextPriceAtomic: "5000",
      pausePaidInputs: false,
      reason: "no outside demand yet, price held",
    });
  });

  it("lowers 20% with outside demand, clamped at the 3000 atomic floor", () => {
    expect(decide("5000", 45)).toMatchObject({ action: "lower", changed: true, nextPriceAtomic: "4000", pausePaidInputs: false });
    expect(decide("4000", 45).nextPriceAtomic).toBe("3200");
    const clamped = decide("3500", 45);
    expect(clamped).toMatchObject({ action: "lower", changed: true, nextPriceAtomic: "3000" });
    expect(clamped.reason).toMatch(/floor/);
    expect(decide("3000", 45)).toMatchObject({ nextPriceAtomic: "3000", changed: false });
  });

  it("never raises a price that is already below the floor when lowering", () => {
    expect(decide("2048", 45)).toMatchObject({ nextPriceAtomic: "2048", changed: false });
  });

  it("holds between 7 and 30 days inclusive", () => {
    for (const days of [7, 15, 30]) {
      expect(decide("5000", days)).toMatchObject({ action: "hold", changed: false, nextPriceAtomic: "5000", pausePaidInputs: false });
    }
  });

  it("holds when there is no cost burn yet", () => {
    const decision = decide("5000", null);
    expect(decision).toMatchObject({ action: "hold", changed: false, runwayDays: null, nextPriceAtomic: "5000" });
    expect(decision.reason).toMatch(/No cost burn/);
  });

  it("always raises by at least one atomic unit", () => {
    expect(decide("1", 1).nextPriceAtomic).toBe("2");
    expect(decide("3", 1).nextPriceAtomic).toBe("4");
    expect(decide("5001", 1).nextPriceAtomic).toBe("6001");
  });
});
