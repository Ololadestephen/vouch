import Link from "next/link";
import { LiveFeed } from "../../components/LiveFeed";
import { getBooks, getReceipts } from "../../lib/api";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ endpoint?: string; status?: string; buyer?: string }>;

export default async function Receipts({ searchParams }: { searchParams: SearchParams }) {
  const { endpoint = "", status = "", buyer = "" } = await searchParams;
  const [receipts, books] = await Promise.all([getReceipts({ endpoint, status, buyer: buyer.trim(), limit: 100 }), getBooks()]);
  const builders = new Set(books?.entries.filter((entry) => entry.isBuilder).map((entry) => entry.counterparty));

  return (
    <main>
      <h1>Receipts</h1>
      <form method="get" action="/receipts" className="filters">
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
        <Link href="/receipts">Clear</Link>
      </form>
      <LiveFeed receipts={receipts} builders={builders} title="Answers" emptyText="No matching receipts" />
    </main>
  );
}
