import { type SupportedPair, parsePair } from "../quorum/types.js";
import { parseToleranceBps } from "./pricing.js";

export type PriceQuery = { pair: SupportedPair; toleranceBps: number };

export function parsePriceQuery(pair: string | null, toleranceBps: string | null): PriceQuery | null {
  const parsedPair = parsePair(pair);
  const parsedTolerance = parseToleranceBps(toleranceBps);
  return parsedPair && parsedTolerance !== null ? { pair: parsedPair, toleranceBps: parsedTolerance } : null;
}
