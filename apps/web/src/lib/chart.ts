import type { SeriesPoint } from "./books-types";

export const GRID_LINES = 4;

export type ChartGeometry = {
  outside: string;
  costs: string;
  builder: string | null;
  area: string;
  ticks: { value: number; y: number }[];
  netPositive: boolean;
};

export function chartGeometry(series: SeriesPoint[]): ChartGeometry | null {
  if (series.length < 2) return null;
  const times = series.map((point) => Date.parse(point.timestamp));
  const t0 = Math.min(...times);
  const span = Math.max(...times) - t0;
  const yMax = Math.max(1e-9, ...series.map((point) => Math.max(point.totalRevenueUsd, point.costsUsd)));
  const x = (index: number) => (span === 0 ? index / (series.length - 1) : ((times[index] ?? t0) - t0) / span) * 100;
  const y = (value: number) => (1 - value / yMax) * 100;
  const line = (pick: (point: SeriesPoint) => number) =>
    series.map((point, index) => `${x(index).toFixed(2)},${y(pick(point)).toFixed(2)}`);

  const outside = line((point) => point.outsideRevenueUsd);
  const costs = line((point) => point.costsUsd);
  const builderShown = series.some((point) => point.totalRevenueUsd > point.outsideRevenueUsd);
  return {
    outside: outside.join(" "),
    costs: costs.join(" "),
    builder: builderShown ? line((point) => point.totalRevenueUsd).join(" ") : null,
    area: [...outside, ...[...costs].reverse()].join(" "),
    ticks: Array.from({ length: GRID_LINES + 1 }, (_, index) => {
      const value = (yMax * index) / GRID_LINES;
      return { value, y: Number(y(value).toFixed(2)) };
    }),
    netPositive: (series[series.length - 1]?.netOutsideProfitUsd ?? 0) >= 0,
  };
}
