import Link from "next/link";
import { type Books, type HederaNetworkParam, booksPath } from "../lib/api";
import { formatDate, formatUsd } from "../lib/format";
import { CountUp } from "./CountUp";

function topUpNote(count: number | null): string {
  if (count === null) return "Seed deposit verified.";
  if (count === 0) return "No top-ups since (verified on Mirror Node).";
  return `${count} top-up${count === 1 ? "" : "s"} since seed.`;
}

export function Cell({ label, note, href, children }: { label: string; note?: string; href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="rail-cell">
      <span className="micro">{label}</span>
      <span className="rail-value mono">{children}</span>
      {note ? <span className="muted">{note}</span> : null}
    </Link>
  );
}

export function KpiRail({ books, network }: { books: Books; network: HederaNetworkParam }) {
  const href = booksPath(network);
  const { summary, seed } = books;
  const runway = summary.runwayDays;
  return (
    <>
      <div className="rail">
        <Cell
          href={href}
          label="Outside revenue (USDC)"
          note={summary.builderRevenueUsd > 0 ? `+ ${formatUsd(summary.builderRevenueUsd)} builder test revenue, not counted` : undefined}
        >
          <CountUp value={summary.outsideRevenueUsd} kind="usd" />
        </Cell>
        <Cell href={href} label="Costs (USD)" note="Paid inputs and HCS fees">
          <CountUp value={summary.totalCostsUsd} kind="usd" />
        </Cell>
        <Cell href={href} label="Runway (days)" note={runway === null ? "No cost burn yet" : undefined}>
          {runway === null ? "n/a" : <CountUp value={runway} kind="fixed1" />}
        </Cell>
        <Cell href={href} label="Paid calls" note={`${summary.outsideCallsCount} outside / ${summary.builderCallsCount} builder`}>
          <CountUp value={summary.paidCallsTotal} kind="int" />
        </Cell>
        <Cell href={href} label="Unique outside payers">
          <CountUp value={summary.uniqueOutsidePayers} kind="int" />
        </Cell>
        <Cell href={href} label="Agreement rate">
          {summary.agreementRate === null ? "n/a" : <CountUp value={summary.agreementRate} kind="pct0" />}
        </Cell>
        <Cell href={href} label="Price per call" note={`${summary.currentBasePriceAtomic} atomic, disputed ${summary.currentDisputedPriceUsdc} USDC`}>
          {summary.currentBasePriceUsdc} USDC
        </Cell>
      </div>
      {seed ? (
        <p className="muted">
          <a href={seed.hashScanTxUrl}>
            Seeded once{seed.timestamp ? ` on ${formatDate(seed.timestamp)}` : ""} ({seed.amountHbar} HBAR). {topUpNote(seed.topUpsSinceSeed)}
          </a>
        </p>
      ) : null}
    </>
  );
}
