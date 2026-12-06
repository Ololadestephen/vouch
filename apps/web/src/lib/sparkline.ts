export type SparklineGeometry = { line: string; area: string; zeroY: number };

export const SPARKLINE_WIDTH = 100;
export const SPARKLINE_HEIGHT = 96;
const PAD = 4;

export function sparklineGeometry(values: number[], width = SPARKLINE_WIDTH, height = SPARKLINE_HEIGHT): SparklineGeometry | null {
  if (values.length < 2) return null;
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const range = hi - lo || 1;
  const x = (index: number) => (index / (values.length - 1)) * width;
  const y = (value: number) => PAD + (1 - (value - lo) / range) * (height - 2 * PAD);
  const points = values.map((value, index) => `${x(index).toFixed(2)},${y(value).toFixed(2)}`);
  const zeroY = Number(y(0).toFixed(2));
  return { line: points.join(" "), area: `${points.join(" ")} ${width},${zeroY} 0,${zeroY}`, zeroY };
}
