import type { Books } from "../../lib/books-types";
import { Disclosure } from "../Disclosure";

const PRICE_SOURCES = [
  { pair: "HBAR-USDC", sources: "Coinbase, Kraken, OKX, SaucerSwap + paid oracle7.lien.eth (30 s cache)" },
  { pair: "BTC-USD", sources: "Coinbase, Kraken, OKX, CoinGecko + paid oracle7.lien.eth (30 s cache)" },
];

const COSTS = [
  { input: "oracle7.lien.eth", cost: "about 0.01 HBAR per call, cached 30 s" },
  { input: "TypeSafe Jev", cost: "$0.042 per million input tokens" },
  { input: "NEAR AI models", cost: "per-token rates from the live NEAR AI catalog" },
  { input: "HCS submit", cost: "$0.0001 per answer" },
];

export function PolicyCard({ books }: { books: Books | null }) {
  return (
    <>
      <section className="card">
        <h2>Policy and data sources</h2>
        <h3>Price sources</h3>
        <ul className="plain">
          {PRICE_SOURCES.map((row) => (
            <li key={row.pair}>
              <span className="mono">{row.pair}</span>: {row.sources}
            </li>
          ))}
        </ul>
        <p className="muted">Default tolerance 0.5% (50 bps), configurable from 1 to 1000 bps per request.</p>
        <h3>Signal sources</h3>
        <p>
          HBAR and BTC headlines from Google News, CoinDesk and Cointelegraph RSS, classified by TypeSafe Jev (<code>POST /v1/systemone</code>), NEAR
          AI <code>Qwen/Qwen3.8-27B</code> and NEAR AI <code>z-ai/glm-5.3-flash</code>. Two of three must agree.
        </p>
        <h3>Pricing</h3>
        {books ? (
          <p>
            {books.pricingPolicy.rule} Current base price {books.summary.currentBasePriceUsdc} USDC, disputed answers 50% off, paid inputs{" "}
            {books.pricingPolicy.paidInputsPaused ? "paused" : "active"}.
          </p>
        ) : (
          <p className="muted">The live pricing rule is unavailable right now.</p>
        )}
      </section>
      <Disclosure title="Paid inputs">
        <table className="wraps">
          <tbody>
            {COSTS.map((row) => (
              <tr key={row.input}>
                <td className="mono">{row.input}</td>
                <td>{row.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Disclosure>
    </>
  );
}
