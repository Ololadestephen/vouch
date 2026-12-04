import type { QuorumStatus } from "../quorum/types.js";

export const DEFAULT_DISPUTED_DISCOUNT_BPS = 5000;
export const DEFAULT_TOLERANCE_BPS = 50;
const BPS_DENOMINATOR = 10_000n;
const MIN_TOLERANCE_BPS = 1;
const MAX_TOLERANCE_BPS = 1000;

export function quotePriceAtomic(input: {
  basePriceAtomic: string;
  status: QuorumStatus;
  disputedDiscountBps?: number;
}): string {
  if (input.status === "AGREED") return input.basePriceAtomic;
  const discountBps = BigInt(input.disputedDiscountBps ?? DEFAULT_DISPUTED_DISCOUNT_BPS);
  const discounted = (BigInt(input.basePriceAtomic) * (BPS_DENOMINATOR - discountBps)) / BPS_DENOMINATOR;
  return (discounted < 1n ? 1n : discounted).toString();
}

export function parseToleranceBps(raw: string | null, defaultBps = DEFAULT_TOLERANCE_BPS): number | null {
  if (raw === null) return defaultBps;
  if (!/^\d+$/.test(raw)) return null;
  const bps = Number(raw);
  return bps >= MIN_TOLERANCE_BPS && bps <= MAX_TOLERANCE_BPS ? bps : null;
}
