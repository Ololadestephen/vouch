import Link from "next/link";
import { type Books, type HederaNetworkParam, booksPath } from "../lib/api";
import { CountUp } from "./CountUp";
import { SeedLine } from "./SeedLine";

export function Cell({ label, href, children }: { label: string; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="rail-cell">
      <span className="micro">{label}</span>
      <span className="rail-value mono">{children}</span>
    </Link>
  );
}

export function KpiRail({ books, network }: { books: Books; network: HederaNetworkParam }) {
  const { summary, seed } = books;
  const href = booksPath(network);
  return (
    <>
      <div className="rail four">
        <Cell href={href} label="Outside revenue (USDC)">
          <CountUp value={summary.outsideRevenueUsd} kind="usd" />
        </Cell>
        <Cell href={href} label="Costs (USD)">
          <CountUp value={summary.totalCostsUsd} kind="usd" />
        </Cell>
        <Cell href={href} label="Runway (days)">
          {summary.runwayDays === null ? "n/a" : <CountUp value={summary.runwayDays} kind="fixed1" />}
        </Cell>
        <Cell href={href} label="Unique outside payers">
          <CountUp value={summary.uniqueOutsidePayers} kind="int" />
        </Cell>
      </div>
      <SeedLine seed={seed} />
    </>
  );
}
