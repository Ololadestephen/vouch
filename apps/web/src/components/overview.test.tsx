import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { books, priceRow, series, signalRow, trackRecord, networkRecord } from "../test-support/fixtures";
import { LiveFeed } from "./LiveFeed";
import { OverviewHero } from "./OverviewHero";
import { Sparkline } from "./Sparkline";
import { TrackRecordCard } from "./TrackRecordCard";
import { TryItCard } from "./TryItCard";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams("") }));

const render = (node: React.ReactElement) => renderToStaticMarkup(node);
const builders = new Set(["0.0.11744463"]);

describe("LiveFeed (full table)", () => {
  it("shows formatted values, payments, receipt links, status and builder tags", () => {
    const out = render(<LiveFeed receipts={[priceRow, signalRow]} builders={builders} />);
    expect(out).toContain("Dec 6, 09:26 UTC");
    expect(out).toContain("0.04885");
    expect(out).toContain("neutral 94%");
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/pay1"');
    expect(out).toContain(">0.003000<");
    expect(out).toContain('href="/receipts/price-1"');
    expect(out).toContain("status agreed");
    expect(out).toContain("status disputed");
    expect(out).toContain("builder");
    expect(out).toContain("unpaid");
  });

  it("draws one dot per source, an amber outlier and a hollow failure", () => {
    const out = render(<LiveFeed receipts={[priceRow]} builders={builders} />);
    expect(out).toContain('aria-label="1 in quorum, 1 outliers, 1 failed"');
    expect(out).toContain("dot outlier");
    expect(out).toContain("dot failed");
    expect(out).toContain("kraken: 0.0495, deviation 2.000% (outlier)");
  });

  it("states unreachable and empty feeds", () => {
    expect(render(<LiveFeed receipts={null} builders={builders} />)).toContain("The agent is unreachable right now, so the feed is unavailable.");
    expect(render(<LiveFeed receipts={[]} builders={builders} />)).toContain("No paid calls yet");
    expect(render(<LiveFeed receipts={[]} builders={builders} emptyText="No matching receipts" />)).toContain("No matching receipts");
  });
});

describe("LiveFeed (compact)", () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ ...priceRow, receiptId: `r${i}` }));

  it("links whole rows, caps at six and links to all receipts", () => {
    const out = render(<LiveFeed receipts={rows} builders={builders} allHref="/receipts?network=mainnet" />);
    expect(out.match(/class="ticker-row"/g)).toHaveLength(6);
    expect(out).toContain('href="/receipts/r0"');
    expect(out).not.toContain('href="/receipts/r6"');
    expect(out).toContain('href="/receipts?network=mainnet"');
    expect(out).toContain("09:26 UTC");
    expect(out).toContain("HBAR-USDC");
  });

  it("labels signals and prices and omits buyer and payment columns", () => {
    const out = render(<LiveFeed receipts={[signalRow, priceRow]} builders={builders} allHref="/receipts" />);
    expect(out).toContain("signal");
    expect(out).toContain("price");
    expect(out).not.toContain("0.0.11744463");
    expect(out).not.toContain("0.003000");
  });
});

describe("OverviewHero", () => {
  it("labels testnet and shows the profit with the live HCS link", () => {
    const out = render(<OverviewHero books={books} trackRecord={trackRecord} network="testnet" />);
    expect(out).toContain("Net outside profit · Hedera testnet");
    expect(out).toContain("$0.4717");
    expect(out).toContain('href="/books"');
    expect(out).toContain('href="https://mirror.test/messages/10"');
    expect(out).toContain("HCS #10");
    expect(out).toContain("Market data an agent can check");
  });

  it("uses the mainnet record, label and books link", () => {
    const out = render(<OverviewHero books={books} trackRecord={trackRecord} network="mainnet" />);
    expect(out).toContain("Net outside profit · Hedera mainnet");
    expect(out).toContain('href="/books?network=mainnet"');
  });

  it("drops the live indicator when the network has no track record", () => {
    const out = render(<OverviewHero books={books} trackRecord={{ ...trackRecord, mainnet: null }} network="mainnet" />);
    expect(out).not.toContain("HCS #");
    expect(render(<OverviewHero books={books} trackRecord={null} network="testnet" />)).not.toContain("class=\"live\"");
  });

  it("does not paint a loss green", () => {
    const loss = { ...books, summary: { ...books.summary, netOutsideProfitUsd: -0.02 } };
    const out = render(<OverviewHero books={loss} trackRecord={null} network="testnet" />);
    expect(out).toContain("-$0.0200");
    expect(out).not.toContain("hero-number up");
  });
});

describe("Sparkline", () => {
  it("draws a line and zero baseline with first and last dates", () => {
    const out = render(<Sparkline series={series} />);
    expect(out).toContain("<polyline");
    expect(out).toContain("Dec 4, 2026");
    expect(out).toContain("Dec 6, 2026");
  });

  it("renders nothing for fewer than two points", () => {
    expect(render(<Sparkline series={series.slice(0, 1)} />)).toBe("");
  });
});

describe("TrackRecordCard", () => {
  it("shows testnet counts, bars and one proof link per number", () => {
    const out = render(<TrackRecordCard trackRecord={trackRecord} initialNetwork="testnet" />);
    expect(out).toContain("Hedera testnet (10)");
    expect(out).toContain("Hedera mainnet (7)");
    expect(out).toContain("since Dec 4, 2026 · 47.5 h");
    expect(out).toContain('href="https://hashscan.io/topic/0.0.5"');
    expect(out).toContain('href="https://mirror.test/messages/4"');
    expect(out).toContain('href="https://mirror.test/messages/9"');
    expect(out).toContain("80.0%");
    expect(out).toContain("20.0%");
    expect(out).toContain("3 outliers · 11 source failures");
    expect(out).toContain("kraken");
    expect(out).toContain("66.7%");
    expect(out).not.toContain("Built strictly from receipts");
  });

  it("starts on mainnet only when mainnet exists", () => {
    const main = render(<TrackRecordCard trackRecord={trackRecord} initialNetwork="mainnet" />);
    expect(main).toContain('class="active">Hedera mainnet');
    const fallback = render(<TrackRecordCard trackRecord={{ ...trackRecord, mainnet: null }} initialNetwork="mainnet" />);
    expect(fallback).toContain('class="active">Hedera testnet');
    expect(fallback).not.toContain("Hedera mainnet (");
  });

  it("renders a source without examples as plain text and handles empty records", () => {
    const out = render(<TrackRecordCard trackRecord={trackRecord} initialNetwork="testnet" />);
    expect(out).toContain("0 / 8");
    const empty = networkRecord("hedera:testnet", {
      totalAnswers: 0, agreedRate: null, disputedRate: null, outliersBySource: [], signalVoteSplits: [], agreedExamples: [], disputedExamples: [],
      uptimeSinceLaunch: null, firstAnswerAt: null,
    });
    const html = render(<TrackRecordCard trackRecord={{ ...trackRecord, testnet: empty }} initialNetwork="testnet" />);
    expect(html).toContain("no anchored answers yet");
    expect(html).toContain("No outliers or failures recorded yet");
    expect(html).toContain("No signal answers yet");
    expect(html).toContain("n/a");
  });

  it("explains an unreachable track record", () => {
    expect(render(<TrackRecordCard trackRecord={null} initialNetwork="testnet" />)).toContain("The track record is unavailable right now.");
  });
});

describe("TryItCard", () => {
  it("shows the SDK snippet with both networks and the probe action", () => {
    const out = render(<TryItCard agentUrl="https://agent.test" />);
    expect(out).toContain("Try it");
    expect(out).toContain("hedera:testnet");
    expect(out).toContain('or &quot;hedera:mainnet&quot;');
    expect(out).toContain("Probe live 402 quote");
    expect(out).toContain("price HBAR-USDC");
  });
});
