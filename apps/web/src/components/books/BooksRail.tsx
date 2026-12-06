import { type HederaNetworkParam, booksPath } from "../../lib/api";
import type { BooksSummary } from "../../lib/books-types";
import { CountUp } from "../CountUp";
import { Cell } from "../KpiRail";

export function BooksRail({ summary, network }: { summary: BooksSummary; network: HederaNetworkParam }) {
  const margin = summary.avgMarginPerSaleUsd;
  const href = booksPath(network);
  return (
    <div className="rail four">
      <Cell href={href} label="Outside revenue (USDC)">
        <CountUp value={summary.outsideRevenueUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Costs (USD)">
        <CountUp value={summary.totalCostsUsd} kind="usd" />
      </Cell>
      <Cell href={href} label="Avg margin per sale">
        {margin === null ? "n/a" : <CountUp value={margin} kind="usd" />}
      </Cell>
      <Cell href={href} label="Runway (days)">
        {summary.runwayDays === null ? "n/a" : <CountUp value={summary.runwayDays} kind="fixed1" />}
      </Cell>
    </div>
  );
}
