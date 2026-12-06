import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { books, ledgerEntries, marginRows, series } from "../test-support/fixtures";
import { AllFigures } from "./books/AllFigures";
import { BooksChart } from "./books/BooksChart";
import { BooksRail } from "./books/BooksRail";
import { LedgerTable } from "./books/LedgerTable";
import { MarginTable } from "./books/MarginTable";
import { PolicyPanel } from "./books/PolicyPanel";
import { TachiSection } from "./books/TachiSection";
import { tachi } from "../test-support/fixtures";

const render = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("BooksChart", () => {
  it("leads with the profit number and labels both axes", () => {
    const out = render(<BooksChart series={series} netOutsideProfitUsd={0.4717} />);
    expect(out).toContain("$0.4717");
    expect(out).toContain("hero-number up");
    expect(out).toContain("$0.5500");
    expect(out).toContain("Dec 4, 2026");
    expect(out).toContain("Dec 6, 2026");
    expect(out).toContain("ch-area up");
    expect(out).toContain("total revenue incl. builder test wallets");
  });

  it("shades a loss neutrally and says when there is too little data", () => {
    expect(render(<BooksChart series={series.map((p) => ({ ...p, netOutsideProfitUsd: -0.1 }))} netOutsideProfitUsd={-0.1} />)).toContain("ch-area neutral");
    const sparse = render(<BooksChart series={series.slice(0, 1)} netOutsideProfitUsd={0} />);
    expect(sparse).toContain("Not enough events yet to draw a chart.");
  });

  it("omits the builder legend when builders earned nothing", () => {
    const outsideOnly = series.map((p) => ({ ...p, totalRevenueUsd: p.outsideRevenueUsd }));
    expect(render(<BooksChart series={outsideOnly} netOutsideProfitUsd={0.4} />)).not.toContain("builder test wallets");
  });
});

describe("LedgerTable", () => {
  it("signs amounts, tags builders and links tx and ledger messages only", () => {
    const out = render(<LedgerTable entries={ledgerEntries} />);
    expect(out).toContain('id="ledger"');
    expect(out).toContain("+$0.003000");
    expect(out).toContain("−$0.000100");
    expect(out).toContain("builder");
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/0.0.1-1-2"');
    expect(out).toContain("ledger #129");
    expect(out).not.toContain(">json<");
  });

  it("states an empty ledger", () => {
    expect(render(<LedgerTable entries={[]} />)).toContain("No ledger events yet");
  });
});

describe("MarginTable", () => {
  it("counts sales in a closed disclosure and shows margins as profit", () => {
    const out = render(<MarginTable rows={marginRows} />);
    expect(out).toContain("Margin per sale (2 sales)");
    expect(out).toContain("86.6%");
    expect(out).toContain('href="/receipts/r1"');
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/0.0.1-1-2"');
    expect(out).toContain("status pending");
    expect(out).toContain("n/a");
  });

  it("says when there are no sales", () => {
    expect(render(<MarginTable rows={[]} />)).toContain("No sales yet");
  });
});

describe("BooksRail and AllFigures", () => {
  it("shows four headline cells linking to the matching network", () => {
    const out = render(<BooksRail summary={books.summary} network="mainnet" />);
    expect(out.match(/class="rail-cell"/g)).toHaveLength(4);
    expect(out).toContain('href="/books?network=mainnet"');
    expect(out).toContain("$0.0026");
    expect(out).toContain("Avg margin per sale");
  });

  it("moves every other figure into a closed disclosure with its notes", () => {
    const out = render(<AllFigures summary={books.summary} />);
    expect(out).toContain("All figures");
    expect(out).toContain("150 (140 outside / 10 builder)");
    expect(out).toContain("86%");
    expect(out).toContain("0.003 USDC (3000 atomic, disputed 0.0015 USDC)");
    expect(out).toContain("$1.90 (1.2 USDC + 15.50 HBAR)");
    expect(out).toContain("Builder test revenue");
  });

  it("omits builder revenue when none and prints n/a without margin or agreement", () => {
    const out = render(<AllFigures summary={{ ...books.summary, builderRevenueUsd: 0, agreementRate: null, avgMarginPerSaleUsd: null }} />);
    expect(out).not.toContain("Builder test revenue");
    expect(out).toContain("n/a");
  });
});

describe("PolicyPanel", () => {
  it("shows the rule, the last three changes and the rest in a disclosure", () => {
    const out = render(<PolicyPanel books={books} />);
    expect(out).toContain("Raise base price 20% when runway drops under 7 days.");
    expect(out).toContain("reason 1");
    expect(out).toContain("reason 3");
    expect(out).toContain("Earlier changes (2)");
    expect(out).toContain("hold: no outside sale");
    expect(out).toContain("runway 782.1d");
    expect(out).not.toContain("Disputed price");
  });

  it("omits the earlier disclosure for short histories and reports paused inputs", () => {
    const short = { ...books, pricingPolicy: { ...books.pricingPolicy, recentChanges: books.pricingPolicy.recentChanges.slice(0, 2), paidInputsPaused: true, lastEvaluation: null } };
    const out = render(<PolicyPanel books={short} />);
    expect(out).not.toContain("Earlier changes");
    expect(out).toContain("paused (runway low)");
    expect(out).toContain("none since the last restart");
    const none = render(<PolicyPanel books={{ ...books, pricingPolicy: { ...books.pricingPolicy, recentChanges: [] } }} />);
    expect(none).toContain("No price changes yet");
  });
});

describe("TachiSection", () => {
  it("keeps the anchor, contract links and the charges table", () => {
    const out = render(<TachiSection tachi={tachi} />);
    expect(out).toContain('id="tachi"');
    expect(out).toContain('href="https://explorer.test/address/0xbilling"');
    expect(out).toContain('href="https://explorer.test/tx/0xtx"');
    expect(out).toContain("0.005000");
    expect(out).not.toContain("tUSDC collected");
  });

  it("shows collected tokens when non-zero and an empty state", () => {
    const withTokens = { ...tachi, summary: { ...tachi.summary, totalTestTokensAtomic: "10000" } };
    expect(render(<TachiSection tachi={withTokens} />)).toContain("tUSDC collected");
    expect(render(<TachiSection tachi={{ ...tachi, entries: [] }} />)).toContain("No Tachi events yet");
  });
});
