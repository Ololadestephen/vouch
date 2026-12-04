export const LOW_RUNWAY_DAYS = 7;
export const HIGH_RUNWAY_DAYS = 30;
export const ADAPTIVE_STEP_PCT = 20;
export const PRICING_POLICY_DESCRIPTION =
  "Raise base price 20% when runway drops under 7 days (and pause paid inputs); lower 20% when runway exceeds 30 days. Disputed answers are 50% off.";

export type AdaptivePriceDecision = {
  action: "raise" | "lower" | "hold";
  changed: boolean;
  previousPriceAtomic: string;
  nextPriceAtomic: string;
  runwayDays: number | null;
  pausePaidInputs: boolean;
  reason: string;
};

const PERCENT = 100n;
const ROUNDING_HALF = 50n;
const RAISE_FACTOR = BigInt(100 + ADAPTIVE_STEP_PCT);
const LOWER_FACTOR = BigInt(100 - ADAPTIVE_STEP_PCT);

function roundedDays(days: number): string {
  return `${days.toFixed(1)}d`;
}

export function evaluateAdaptivePrice(input: {
  currentPriceAtomic: string;
  runwayDays: number | null;
}): AdaptivePriceDecision {
  const current = BigInt(input.currentPriceAtomic);
  const { runwayDays } = input;
  const base = { previousPriceAtomic: input.currentPriceAtomic, runwayDays };

  if (runwayDays !== null && runwayDays < LOW_RUNWAY_DAYS) {
    const scaled = (current * RAISE_FACTOR + ROUNDING_HALF) / PERCENT;
    const next = scaled <= current ? current + 1n : scaled;
    return {
      ...base,
      action: "raise",
      changed: true,
      nextPriceAtomic: next.toString(),
      pausePaidInputs: true,
      reason: `Runway fell below ${LOW_RUNWAY_DAYS} days (${roundedDays(runwayDays)}): raised base price ${ADAPTIVE_STEP_PCT}% and paused paid inputs`,
    };
  }

  if (runwayDays !== null && runwayDays > HIGH_RUNWAY_DAYS) {
    const scaled = (current * LOWER_FACTOR + ROUNDING_HALF) / PERCENT;
    const next = scaled < 1n ? 1n : scaled;
    return {
      ...base,
      action: "lower",
      changed: next !== current,
      nextPriceAtomic: next.toString(),
      pausePaidInputs: false,
      reason: `Runway rose above ${HIGH_RUNWAY_DAYS} days (${roundedDays(runwayDays)}): lowered base price ${ADAPTIVE_STEP_PCT}% to win volume`,
    };
  }

  return {
    ...base,
    action: "hold",
    changed: false,
    nextPriceAtomic: input.currentPriceAtomic,
    pausePaidInputs: false,
    reason:
      runwayDays === null
        ? "No cost burn yet: holding base price"
        : `Runway ${roundedDays(runwayDays)} is between ${LOW_RUNWAY_DAYS} and ${HIGH_RUNWAY_DAYS} days: holding base price`,
  };
}
