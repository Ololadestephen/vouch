import { formatUsd, usdDigits } from "./format";

export type CountKind = "usd" | "int" | "fixed1" | "pct0" | "pct1";

export const COUNT_UP_MS = 900;

export function formatCount(kind: CountKind, value: number): string {
  switch (kind) {
    case "usd":
      return formatUsd(value);
    case "int":
      return String(value);
    case "fixed1":
      return value.toFixed(1);
    case "pct0":
      return `${(value * 100).toFixed(0)}%`;
    case "pct1":
      return `${(value * 100).toFixed(1)}%`;
  }
}

export const easeOutCubic = (progress: number): number => 1 - (1 - progress) ** 3;

export function countUpFrame(kind: CountKind, target: number, progress: number): string {
  if (progress >= 1) return formatCount(kind, target);
  const current = target * easeOutCubic(Math.max(0, progress));
  switch (kind) {
    case "usd":
      return `${current < 0 ? "-" : ""}$${Math.abs(current).toFixed(usdDigits(target))}`;
    case "int":
      return String(Math.round(current));
    default:
      return formatCount(kind, current);
  }
}
