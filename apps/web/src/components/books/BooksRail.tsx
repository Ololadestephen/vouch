import { type HederaNetworkParam, booksPath } from "../../lib/api";
import type { BooksSummary } from "../../lib/books-types";
import { CountUp } from "../CountUp";
import { Cell } from "../KpiRail";

export function BooksRail({ summary, network }: { summary: BooksSummary; network: HederaNetworkParam }) {
  const margin = summary.avgMarginPerSaleUsd;
  const href = booksPath(network);
  return (
    <div className="rail four">
      <Cell href={href} label="Balance">
        <CountUp value={summary.balanceTotalUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Avg daily burn">
        <CountUp value={summary.avgDailyCostUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Avg margin per sale">
        {margin === null ? "n/a" : <CountUp value={margin} kind="usd" />}
      </Cell>
      <Cell href={href} label="Net total profit">
        <CountUp value={summary.netTotalProfitUsd} kind="usd" />
      </Cell>
    </div>
  );
}
