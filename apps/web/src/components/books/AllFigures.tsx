import { formatUsd } from "../../lib/api";
import type { BooksSummary } from "../../lib/books-types";
import { Disclosure } from "../Disclosure";

export function AllFigures({ summary }: { summary: BooksSummary }) {
  const rows: [string, string][] = [
    ["Paid calls", `${summary.paidCallsTotal} (${summary.outsideCallsCount} outside / ${summary.builderCallsCount} builder)`],
    ["Unique outside payers", String(summary.uniqueOutsidePayers)],
    ["Agreement rate", summary.agreementRate === null ? "n/a" : `${(summary.agreementRate * 100).toFixed(0)}%`],
    [
      "Price per call",
      `${summary.currentBasePriceUsdc} USDC (${summary.currentBasePriceAtomic} atomic, disputed ${summary.currentDisputedPriceUsdc} USDC)`,
    ],
    ["Balance", `${formatUsd(summary.balanceTotalUsd)} (${summary.balanceUsdc} USDC + ${summary.balanceHbar.toFixed(2)} HBAR)`],
    ["Avg daily burn", formatUsd(summary.avgDailyCostUsd)],
    [
      "Avg margin per sale",
      summary.avgMarginPerSaleUsd === null
        ? "n/a"
        : `${formatUsd(summary.avgMarginPerSaleUsd)}${summary.avgMarginPct === null ? "" : ` (${(summary.avgMarginPct * 100).toFixed(1)}% of revenue)`}`,
    ],
    ["Net total profit", `${formatUsd(summary.netTotalProfitUsd)} (incl. builder test revenue)`],
  ];
  if (summary.builderRevenueUsd > 0) rows.push(["Builder test revenue", `${formatUsd(summary.builderRevenueUsd)} (not counted)`]);
  return (
    <Disclosure title="All figures">
      <dl className="proof">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt>{label}</dt>
            <dd className="mono">{value}</dd>
          </div>
        ))}
      </dl>
    </Disclosure>
  );
}
