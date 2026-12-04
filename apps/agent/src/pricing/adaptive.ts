export const LOW_RUNWAY_DAYS = 7;
export const HIGH_RUNWAY_DAYS = 30;
export const ADAPTIVE_STEP_PCT = 20;
export const MIN_BASE_PRICE_ATOMIC = 3000n;
export const NO_DEMAND_REASON = "no outside demand yet, price held";
export const PRICING_POLICY_DESCRIPTION =
  "Raise base price 20% when runway drops under 7 days (and pause paid inputs); lower 20% when runway exceeds 30 days and the last 6h window had at least one outside sale (floor 0.003 USDC). Disputed answers are 50% off.";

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
  outsideSalesInWindow: number;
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
    if (input.outsideSalesInWindow < 1) {
      return {
        ...base,
        action: "hold",
        changed: false,
        nextPriceAtomic: input.currentPriceAtomic,
        pausePaidInputs: false,
        reason: NO_DEMAND_REASON,
      };
    }
    const scaled = (current * LOWER_FACTOR + ROUNDING_HALF) / PERCENT;
    const clamped = scaled < MIN_BASE_PRICE_ATOMIC;
    const target = clamped ? MIN_BASE_PRICE_ATOMIC : scaled;
    const next = target < current ? target : current;
    const how = clamped
      ? `lowered base price to the ${MIN_BASE_PRICE_ATOMIC} atomic floor`
      : `lowered base price ${ADAPTIVE_STEP_PCT}% to win volume`;
    return {
      ...base,
      action: "lower",
      changed: next !== current,
      nextPriceAtomic: next.toString(),
      pausePaidInputs: false,
      reason: `Runway rose above ${HIGH_RUNWAY_DAYS} days (${roundedDays(runwayDays)}) with outside demand: ${how}`,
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
