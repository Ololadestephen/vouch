import { formatDate, formatUsd } from "../../lib/api";
import type { SeriesPoint } from "../../lib/books-types";

const W = 760;
const H = 240;
const PAD = { left: 64, right: 16, top: 16, bottom: 32 };
const GRID_LINES = 4;

export function BooksChart({ series }: { series: SeriesPoint[] }) {
  if (series.length < 2) {
    return (
      <section className="card">
        <h2>Cumulative revenue vs costs</h2>
        <p className="muted">Not enough events yet to draw a chart.</p>
      </section>
    );
  }

  const times = series.map((point) => Date.parse(point.timestamp));
  const t0 = Math.min(...times);
  const span = Math.max(...times) - t0;
  const yMax = Math.max(1e-9, ...series.map((point) => Math.max(point.totalRevenueUsd, point.costsUsd)));
  const x = (index: number) => PAD.left + ((span === 0 ? index / (series.length - 1) : ((times[index] ?? t0) - t0) / span) * (W - PAD.left - PAD.right));
  const y = (value: number) => PAD.top + (1 - value / yMax) * (H - PAD.top - PAD.bottom);
  const line = (pick: (point: SeriesPoint) => number) => series.map((point, i) => `${x(i).toFixed(1)},${y(pick(point)).toFixed(1)}`);

  const outside = line((point) => point.outsideRevenueUsd);
  const costs = line((point) => point.costsUsd);
  const lastNet = series[series.length - 1]?.netOutsideProfitUsd ?? 0;
  const netFill = lastNet >= 0 ? "#4FD1C5" : "#FC8181";
  const builderShown = series.some((point) => point.totalRevenueUsd > point.outsideRevenueUsd);

  return (
    <section className="card">
      <h2>Cumulative revenue vs costs</h2>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Cumulative outside revenue and costs over time" className="chart">
        {Array.from({ length: GRID_LINES + 1 }, (_, i) => {
          const value = (yMax * i) / GRID_LINES;
          return (
            <g key={`grid-${value}`}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(value)} y2={y(value)} stroke="#232830" />
              <text x={PAD.left - 8} y={y(value) + 4} textAnchor="end" className="chart-label">
                {formatUsd(value)}
              </text>
            </g>
          );
        })}
        <polygon points={[...outside, ...[...costs].reverse()].join(" ")} fill={netFill} opacity="0.12" />
        {builderShown ? (
          <polyline points={line((point) => point.totalRevenueUsd).join(" ")} fill="none" stroke="#8A93A0" strokeDasharray="4 4" />
        ) : null}
        <polyline points={outside.join(" ")} fill="none" stroke="#4FD1C5" strokeWidth="2" />
        <polyline points={costs.join(" ")} fill="none" stroke="#FC8181" strokeWidth="2" />
        <text x={PAD.left} y={H - 8} className="chart-label">
          {formatDate(series[0]?.timestamp ?? "")}
        </text>
        <text x={W - PAD.right} y={H - 8} textAnchor="end" className="chart-label">
          {formatDate(series[series.length - 1]?.timestamp ?? "")}
        </text>
      </svg>
      <p className="legend muted">
        <span className="c-accent">━</span> outside revenue <span className="c-danger">━</span> costs{" "}
        {builderShown ? (
          <>
            <span className="c-muted">┅</span> total revenue incl. builder test wallets{" "}
          </>
        ) : null}
        · shaded: net outside profit
      </p>
    </section>
  );
}
