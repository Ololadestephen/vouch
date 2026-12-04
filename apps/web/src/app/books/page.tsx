import { AGENT_URL, type HederaNetworkParam, formatUsd, getBooks, getTachiBooks } from "../../lib/api";
import { NetworkSwitch } from "../../components/NetworkSwitch";
import { BooksChart } from "../../components/books/BooksChart";
import { LedgerTable } from "../../components/books/LedgerTable";
import { MarginTable } from "../../components/books/MarginTable";
import { TachiSection } from "../../components/books/TachiSection";
import { PolicyPanel } from "../../components/books/PolicyPanel";
import { KpiStrip } from "../../components/KpiStrip";

export const dynamic = "force-dynamic";

export default async function BooksPage({ searchParams }: { searchParams: Promise<{ network?: string }> }) {
  const network: HederaNetworkParam = (await searchParams).network === "mainnet" ? "mainnet" : "testnet";
  const mainnet = network === "mainnet";
  const [books, tachi] = await Promise.all([getBooks(network), mainnet ? Promise.resolve(null) : getTachiBooks()]);
  if (!books) {
    return (
      <main>
        <div className="books-head">
          <h1>Books</h1>
          <NetworkSwitch basePath="/books" active={network} />
        </div>
        <p className="muted">
          {mainnet ? "Mainnet books are unavailable right now." : "The books are unavailable right now because the agent is unreachable."}
        </p>
      </main>
    );
  }
  const { summary } = books;
  const margin = summary.avgMarginPerSaleUsd;

  return (
    <main>
      <div className="books-head">
        <h1>
          Books {mainnet ? <span className="badge">Hedera mainnet</span> : null}
        </h1>
        <NetworkSwitch basePath="/books" active={network} />
        <span className="mono">
          <a href={books.hcsLedgerTopicUrl}>HCS ledger {books.hcsLedgerTopicId}</a> ·{" "}
          <a href={`${AGENT_URL}/v1/books.csv${mainnet ? "?network=mainnet" : ""}`}>Export CSV</a>
        </span>
      </div>
      <KpiStrip books={books} />
      <div className="kpis compact">
        <div className="kpi">
          <div className="label">Balance</div>
          <div className="value">{formatUsd(summary.balanceTotalUsd)}</div>
          <div className="note">
            {summary.balanceUsdc} USDC + {summary.balanceHbar.toFixed(2)} HBAR
          </div>
        </div>
        <div className="kpi">
          <div className="label">Avg daily burn</div>
          <div className="value">{formatUsd(summary.avgDailyCostUsd)}</div>
        </div>
        <div className="kpi">
          <div className="label">Avg margin per sale</div>
          <div className="value good">{margin === null ? "n/a" : formatUsd(margin)}</div>
          <div className="note">{summary.avgMarginPct === null ? "" : `${(summary.avgMarginPct * 100).toFixed(1)}% of revenue`}</div>
        </div>
        <div className="kpi">
          <div className="label">Net total profit</div>
          <div className="value">{formatUsd(summary.netTotalProfitUsd)}</div>
          <div className="note">incl. builder test revenue</div>
        </div>
      </div>
      <div className="grid12">
        <div className="col-8">
          <BooksChart series={books.cumulativeSeries} />
          <MarginTable rows={books.marginPerSale} />
          <LedgerTable entries={books.entries} />
          {tachi?.configured ? <TachiSection tachi={tachi} /> : null}
        </div>
        <div className="col-4">
          <PolicyPanel books={books} />
        </div>
      </div>
    </main>
  );
}
