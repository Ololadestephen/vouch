import type { BooksSummary } from "../../lib/books-types";
import { CountUp } from "../CountUp";
import { Cell } from "../KpiRail";

export function BooksRail({ summary }: { summary: BooksSummary }) {
  const margin = summary.avgMarginPerSaleUsd;
  return (
    <div className="rail four">
      <Cell label="Balance" note={`${summary.balanceUsdc} USDC + ${summary.balanceHbar.toFixed(2)} HBAR`}>
        <CountUp value={summary.balanceTotalUsd} kind="usd" />
      </Cell>
      <Cell label="Avg daily burn">
        <CountUp value={summary.avgDailyCostUsd} kind="usd" />
      </Cell>
      <Cell label="Avg margin per sale" note={summary.avgMarginPct === null ? "" : `${(summary.avgMarginPct * 100).toFixed(1)}% of revenue`}>
        {margin === null ? "n/a" : <CountUp value={margin} kind="usd" />}
      </Cell>
      <Cell label="Net total profit" note="incl. builder test revenue">
        <CountUp value={summary.netTotalProfitUsd} kind="usd" />
      </Cell>
    </div>
  );
}
