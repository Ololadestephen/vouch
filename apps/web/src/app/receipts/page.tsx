import Link from "next/link";
import { LiveFeed } from "../../components/LiveFeed";
import { NetworkSwitch } from "../../components/NetworkSwitch";
import { type HederaNetworkParam, getBooks, getReceipts } from "../../lib/api";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ endpoint?: string; status?: string; buyer?: string; network?: string }>;

export default async function Receipts({ searchParams }: { searchParams: SearchParams }) {
  const { endpoint = "", status = "", buyer = "", network: rawNetwork } = await searchParams;
  const network: HederaNetworkParam = rawNetwork === "mainnet" ? "mainnet" : "testnet";
  const [receipts, books] = await Promise.all([
    getReceipts({ endpoint, status, buyer: buyer.trim(), limit: 100, network }),
    getBooks(network),
  ]);
  const builders = new Set(books?.entries.filter((entry) => entry.isBuilder).map((entry) => entry.counterparty));

  return (
    <main>
      <div className="books-head">
        <h1>Receipts</h1>
        <NetworkSwitch basePath="/receipts" active={network} />
      </div>
      <section className="card filter-bar">
        <form method="get" action="/receipts" className="filters">
          {network === "mainnet" ? <input type="hidden" name="network" value="mainnet" /> : null}
          <label>
            Endpoint
            <select name="endpoint" defaultValue={endpoint}>
              <option value="">All</option>
              <option value="/v1/price">/v1/price</option>
              <option value="/v1/signal">/v1/signal</option>
            </select>
          </label>
          <label>
            Status
            <select name="status" defaultValue={status}>
              <option value="">All</option>
              <option value="AGREED">AGREED</option>
              <option value="DISPUTED">DISPUTED</option>
            </select>
          </label>
          <div className="field">
            <label htmlFor="buyer">Buyer</label>
            <input id="buyer" name="buyer" aria-label="Buyer account" defaultValue={buyer} className="mono" />
          </div>
          <button type="submit">Apply</button>
          <Link href={network === "mainnet" ? "/receipts?network=mainnet" : "/receipts"}>Clear</Link>
        </form>
      </section>
      <LiveFeed receipts={receipts} builders={builders} title="Answers" emptyText="No matching receipts" />
    </main>
  );
}
