import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { books } from "../test-support/fixtures";
import { CountUp } from "./CountUp";
import { Disclosure } from "./Disclosure";
import { HashChip } from "./HashChip";
import { KpiRail } from "./KpiRail";
import { LiveIndicator } from "./LiveIndicator";
import { NetworkSwitch } from "./NetworkSwitch";
import { ProofLink } from "./ProofLink";
import { SeedLine } from "./SeedLine";
import { Sk, SkPanel, SkRow } from "./Skeleton";
import { StatusPill } from "./StatusPill";

vi.mock("next/navigation", () => ({ usePathname: () => "/books", useSearchParams: () => new URLSearchParams("network=mainnet") }));

const render = (node: React.ReactElement) => renderToStaticMarkup(node);

describe("small primitives", () => {
  it("renders status pills with their state class", () => {
    expect(render(<StatusPill status="AGREED" />)).toContain('class="status agreed"');
    expect(render(<StatusPill status="DISPUTED" />)).toContain("status disputed");
    expect(render(<StatusPill status="PENDING" />)).toContain("status pending");
  });

  it("renders proof links as chips pointing at the proof", () => {
    expect(render(<ProofLink href="https://mirror.test/m/3">HCS #3</ProofLink>)).toBe('<a href="https://mirror.test/m/3" class="proof-chip">HCS #3</a>');
  });

  it("shortens a hash and links it when given an href", () => {
    const out = render(<HashChip value={"0x" + "a".repeat(64)} href="https://hashscan.io/x" />);
    expect(out).toContain("0xaaaaaa…aaaaaa");
    expect(out).toContain('href="https://hashscan.io/x"');
    expect(render(<HashChip value="0xabc" />)).not.toContain("<a ");
  });

  it("keeps disclosure content in the markup but closed", () => {
    const out = render(<Disclosure title="Raw proof">hidden detail</Disclosure>);
    expect(out).toContain("<summary>Raw proof</summary>");
    expect(out).toContain("hidden detail");
    expect(out).not.toContain(" open");
  });

  it("renders the final count-up text on the server", () => {
    expect(render(<CountUp value={0.4717} kind="usd" />)).toBe("$0.4717");
    expect(render(<CountUp value={86.04} kind="fixed1" />)).toBe("86.0");
    expect(render(<CountUp value={0.8} kind="pct0" />)).toBe("80%");
  });

  it("renders skeleton blocks marked hidden from assistive tech", () => {
    expect(render(<Sk height={20} width="30%" />)).toContain('aria-hidden="true"');
    expect(render(<SkRow count={3} />).match(/class="sk"/g)).toHaveLength(3);
    expect(render(<SkPanel rows={2} />)).toContain('aria-busy="true"');
  });

  it("links the live indicator to the HCS message with a render-safe age", () => {
    const out = render(<LiveIndicator sequence={194} url="https://mirror.test/194" lastAnswerAt="2026-12-06T09:00:00.000Z" />);
    expect(out).toContain('href="https://mirror.test/194"');
    expect(out).toContain("HCS #194");
    expect(out).not.toContain("ago");
  });
});

describe("NetworkSwitch", () => {
  it("marks the active network and keeps the mainnet query", () => {
    const testnet = render(<NetworkSwitch basePath="/books" active="testnet" />);
    expect(testnet).toMatch(/class="active"[^>]*>Hedera testnet|href="\/books" class="active"|class="active" href="\/books"/);
    expect(testnet).toContain('href="/books?network=mainnet"');
    const mainnet = render(<NetworkSwitch basePath="/" active="mainnet" />);
    expect(mainnet).toMatch(/class="active"[^>]*>Hedera mainnet|href="\/\?network=mainnet" class="active"/);
  });
});

describe("SeedLine and KpiRail", () => {
  it("states the seed and that nothing topped it up", () => {
    const out = render(<SeedLine seed={books.seed} />);
    expect(out).toContain("Seeded once on Dec 4, 2026 (20 HBAR). No top-ups since (verified on Mirror Node).");
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/seed"');
  });

  it("pluralises top-ups and handles an unknown count or no seed", () => {
    expect(render(<SeedLine seed={{ ...books.seed!, topUpsSinceSeed: 1 }} />)).toContain("1 top-up since seed.");
    expect(render(<SeedLine seed={{ ...books.seed!, topUpsSinceSeed: 3 }} />)).toContain("3 top-ups since seed.");
    expect(render(<SeedLine seed={{ ...books.seed!, topUpsSinceSeed: null, timestamp: null }} />)).toContain("Seeded once (20 HBAR). Seed deposit verified.");
    expect(render(<SeedLine seed={null} />)).toBe("");
  });

  it("shows exactly four KPI cells linking to the right network books", () => {
    const testnet = render(<KpiRail books={books} network="testnet" />);
    expect(testnet.match(/class="rail-cell"/g)).toHaveLength(4);
    expect(testnet).toContain('href="/books"');
    expect(testnet).toContain("$0.5000");
    expect(testnet).toContain("38.5");
    expect(testnet).toContain(">15<");
    expect(render(<KpiRail books={books} network="mainnet" />)).toContain('href="/books?network=mainnet"');
  });

  it("shows n/a when there is no runway", () => {
    expect(render(<KpiRail books={{ ...books, summary: { ...books.summary, runwayDays: null } }} network="testnet" />)).toContain("n/a");
  });
});
