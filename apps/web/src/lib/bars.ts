export function ratioWidth(part: number, whole: number): number {
  if (whole <= 0) return 0;
  return Math.min(100, Math.max(0, (part / whole) * 100));
}

export function stackWidths(counts: number[]): number[] {
  const total = counts.reduce((sum, count) => sum + count, 0);
  return counts.map((count) => ratioWidth(count, total));
}

const SEGMENT_OPACITY = [1, 0.6, 0.35, 0.2];

export const segmentOpacity = (index: number): number => SEGMENT_OPACITY[Math.min(index, SEGMENT_OPACITY.length - 1)] ?? 1;

export function scaleToMax(values: number[]): number[] {
  const max = Math.max(0, ...values);
  return values.map((value) => (max <= 0 ? 0 : ratioWidth(value, max)));
}
