export function usdDigits(value: number): number {
  const abs = Math.abs(value);
  if (abs === 0 || abs >= 1) return 2;
  return abs >= 0.01 ? 4 : 6;
}

export function formatUsd(value: number): string {
  return `${value < 0 ? "-" : ""}$${Math.abs(value).toFixed(usdDigits(value))}`;
}

export function formatPrice(value: number): string {
  return value >= 100 ? value.toFixed(2) : value.toPrecision(4);
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  const month = date.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
  const time = date.toISOString().slice(11, 16);
  return `${month} ${date.getUTCDate()}, ${time} UTC`;
}

export const formatClock = (iso: string): string => `${iso.slice(11, 16)} UTC`;

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleString("en-US", { month: "short", timeZone: "UTC" })} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

export const shortHash = (value: string): string => (value.length > 16 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value);

export const shortAccount = (value: string | null): string => (value ? shortHash(value) : "unknown");
