import { formatDate, formatUsd } from "../../lib/api";
import type { SeriesPoint } from "../../lib/books-types";
import { chartGeometry } from "../../lib/chart";
import { CountUp } from "../CountUp";

export function BooksChart({ series, netOutsideProfitUsd }: { series: SeriesPoint[]; netOutsideProfitUsd: number }) {
  const geometry = chartGeometry(series);
  return (
    <section className="card">
      <p className="micro">Net outside profit</p>
      <p className={`hero-number${netOutsideProfitUsd >= 0 ? " up" : ""}`}>
        <CountUp value={netOutsideProfitUsd} kind="usd" />
      </p>
      <p className="muted">Builder wallets excluded</p>
      <h2>Cumulative revenue vs costs</h2>
      {geometry ? (
        <>
          <div className="chart-wrap">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Cumulative outside revenue and costs over time" className="chart">
              {geometry.ticks.map((tick) => (
                <line key={`grid-${tick.y}`} x1="0" x2="100" y1={tick.y} y2={tick.y} className="ch-grid" />
              ))}
              <polygon points={geometry.area} className={`ch-area ${geometry.netPositive ? "up" : "neutral"}`} />
              {geometry.builder ? <polyline points={geometry.builder} className="ch-builder" fill="none" /> : null}
              <polyline points={geometry.costs} className="ch-cost" fill="none" />
              <polyline points={geometry.outside} className="ch-rev" fill="none" />
            </svg>
            {geometry.ticks.map((tick) => (
              <span key={`label-${tick.y}`} className="ch-ylabel mono" style={{ top: `${tick.y}%` }}>
                {formatUsd(tick.value)}
              </span>
            ))}
          </div>
          <div className="ch-xaxis mono muted">
            <span>{formatDate(series[0]?.timestamp ?? "")}</span>
            <span>{formatDate(series[series.length - 1]?.timestamp ?? "")}</span>
          </div>
          <p className="legend muted">
            <span className="lg rev" /> outside revenue <span className="lg cost" /> costs{" "}
            {geometry.builder ? (
              <>
                <span className="lg builder" /> total revenue incl. builder test wallets{" "}
              </>
            ) : null}
            · shaded: net outside profit
          </p>
        </>
      ) : (
        <p className="muted">Not enough events yet to draw a chart.</p>
      )}
    </section>
  );
}
