import Link from "next/link";
import { type Books, formatDate, formatUsd } from "../lib/api";

function Kpi({ label, value, tone, note, hero }: { label: string; value: string; tone?: string; note?: string; hero?: boolean }) {
  return (
    <Link href="/books" className={`kpi${hero ? " hero" : ""}`}>
      <div className="label">{label}</div>
      <div className={`value ${tone ?? ""}`}>{value}</div>
      {note ? <div className="note">{note}</div> : null}
    </Link>
  );
}

export function topUpNote(count: number | null): string {
  if (count === null) return "Seed deposit verified.";
  if (count === 0) return "No top-ups since (verified on Mirror Node).";
  return `${count} top-up${count === 1 ? "" : "s"} since seed.`;
}

export function KpiStrip({ books }: { books: Books }) {
  const { summary, seed } = books;
  const runway = summary.runwayDays;
  let runwayTone = "";
  if (runway !== null) runwayTone = runway < 7 ? "warn" : "good";
  return (
    <>
      <div className="kpis">
        <Kpi
          hero
          label="Net outside profit"
          value={formatUsd(summary.netOutsideProfitUsd)}
          tone={summary.netOutsideProfitUsd >= 0 ? "good" : "bad"}
          note="Builder wallets excluded"
        />
        <Kpi
          label="Outside revenue (USDC)"
          value={formatUsd(summary.outsideRevenueUsd)}
          note={summary.builderRevenueUsd > 0 ? `+ ${formatUsd(summary.builderRevenueUsd)} builder test revenue, not counted` : undefined}
        />
        <Kpi label="Costs (USD)" value={formatUsd(summary.totalCostsUsd)} note="Paid inputs and HCS fees" />
        <Kpi
          label="Runway (days)"
          value={runway === null ? "n/a" : runway.toFixed(1)}
          tone={runwayTone}
          note={runway === null ? "No cost burn yet" : undefined}
        />
      </div>
      {seed ? (
        <p className="muted">
          <a href={seed.hashScanTxUrl}>
            Seeded once{seed.timestamp ? ` on ${formatDate(seed.timestamp)}` : ""} ({seed.amountHbar} HBAR). {topUpNote(seed.topUpsSinceSeed)}
          </a>
        </p>
      ) : null}
      <div className="kpis compact">
        <Kpi label="Paid calls" value={String(summary.paidCallsTotal)} note={`${summary.outsideCallsCount} outside / ${summary.builderCallsCount} builder`} />
        <Kpi label="Unique outside payers" value={String(summary.uniqueOutsidePayers)} />
        <Kpi
          label="Agreement rate"
          value={summary.agreementRate === null ? "n/a" : `${(summary.agreementRate * 100).toFixed(0)}%`}
        />
        <Kpi
          label="Price per call"
          value={`${summary.currentBasePriceUsdc} USDC`}
          note={`${summary.currentBasePriceAtomic} atomic, disputed ${summary.currentDisputedPriceUsdc} USDC`}
        />
      </div>
    </>
  );
}
