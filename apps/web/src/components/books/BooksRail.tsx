import { type HederaNetworkParam, booksPath } from "../../lib/api";
import type { BooksSummary } from "../../lib/books-types";
import { CountUp } from "../CountUp";
import { Cell } from "../KpiRail";

export function BooksRail({ summary, network }: { summary: BooksSummary; network: HederaNetworkParam }) {
  const href = booksPath(network);
  const margin = summary.avgMarginPerSaleUsd;
  return (
    <div className="rail four">
      <Cell href={href} label="Balance" note={`${summary.balanceUsdc} USDC + ${summary.balanceHbar.toFixed(2)} HBAR`}>
        <CountUp value={summary.balanceTotalUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Avg daily burn">
        <CountUp value={summary.avgDailyCostUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Avg margin per sale" note={summary.avgMarginPct === null ? "" : `${(summary.avgMarginPct * 100).toFixed(1)}% of revenue`}>
        {margin === null ? "n/a" : <CountUp value={margin} kind="usd" />}
      </Cell>
      <Cell href={href} label="Net total profit" note="incl. builder test revenue">
        <CountUp value={summary.netTotalProfitUsd} kind="usd" />
      </Cell>
    </div>
  );
}
