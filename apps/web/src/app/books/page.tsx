import { AGENT_URL, type HederaNetworkParam, getBooks, getTachiBooks } from "../../lib/api";
import { NetworkSwitch } from "../../components/NetworkSwitch";
import { BooksChart } from "../../components/books/BooksChart";
import { LedgerTable } from "../../components/books/LedgerTable";
import { MarginTable } from "../../components/books/MarginTable";
import { TachiSection } from "../../components/books/TachiSection";
import { PolicyPanel } from "../../components/books/PolicyPanel";
import { SeedLine } from "../../components/SeedLine";
import { AllFigures } from "../../components/books/AllFigures";
import { BooksRail } from "../../components/books/BooksRail";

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
        <section className="card">
          <p className="muted">
            {mainnet ? "Mainnet books are unavailable right now." : "The books are unavailable right now because the agent is unreachable."}
          </p>
        </section>
      </main>
    );
  }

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
      <BooksChart series={books.cumulativeSeries} netOutsideProfitUsd={books.summary.netOutsideProfitUsd} />
      <LedgerTable entries={books.entries} />
      <BooksRail summary={books.summary} network={network} />
      <SeedLine seed={books.seed} />
      <AllFigures summary={books.summary} />
      <MarginTable rows={books.marginPerSale} />
      <PolicyPanel books={books} />
      {tachi?.configured ? <TachiSection tachi={tachi} /> : null}
    </main>
  );
}
