import { formatDate } from "../lib/format";
import type { SeriesPoint } from "../lib/books-types";
import { SPARKLINE_HEIGHT, SPARKLINE_WIDTH, sparklineGeometry } from "../lib/sparkline";

export function Sparkline({ series }: { series: SeriesPoint[] }) {
  const geometry = sparklineGeometry(series.map((point) => point.netOutsideProfitUsd));
  if (!geometry) return null;
  const first = series[0]?.timestamp;
  const last = series[series.length - 1]?.timestamp;
  return (
    <div className="spark">
      <svg
        viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
        preserveAspectRatio="none"
        role="img"
        aria-label="Cumulative net outside profit over time"
      >
        <defs>
          <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" className="spark-stop" stopOpacity="0.28" />
            <stop offset="100%" className="spark-stop" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2={SPARKLINE_WIDTH} y1={geometry.zeroY} y2={geometry.zeroY} className="spark-zero" />
        <polygon points={geometry.area} fill="url(#spark-fill)" />
        <polyline points={geometry.line} className="spark-line" fill="none" />
      </svg>
      <div className="spark-axis micro">
        <span>{first ? formatDate(first) : ""}</span>
        <span>{last ? formatDate(last) : ""}</span>
      </div>
    </div>
  );
}
