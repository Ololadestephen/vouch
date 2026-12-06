import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CopyButton } from "./CopyButton";
import { Nav } from "./Nav";
import { NetworkBadge } from "./NetworkBadge";
import { Shell } from "./Shell";

const nav = vi.hoisted(() => ({ path: "/", query: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useSearchParams: () => new URLSearchParams(nav.query) }));

const render = (node: React.ReactElement) => renderToStaticMarkup(node);
beforeEach(() => {
  nav.path = "/";
  nav.query = "";
});

describe("NetworkBadge", () => {
  it("follows ?network on network-scoped pages", () => {
    expect(render(<NetworkBadge />)).toContain("Hedera testnet<");
    nav.query = "network=mainnet";
    expect(render(<NetworkBadge />)).toContain("Hedera mainnet<");
    nav.path = "/books";
    expect(render(<NetworkBadge />)).toContain("Hedera mainnet<");
    nav.path = "/receipts";
    nav.query = "";
    expect(render(<NetworkBadge />)).toContain("Hedera testnet<");
  });

  it("says both networks everywhere else, even with a network query", () => {
    nav.query = "network=mainnet";
    for (const path of ["/docs", "/agent", "/receipts/abc", "/nope"]) {
      nav.path = path;
      expect(render(<NetworkBadge />)).toContain("Hedera testnet + mainnet");
    }
  });
});

describe("Nav", () => {
  it("highlights the current section only", () => {
    nav.path = "/books";
    const out = render(<Nav />);
    expect(out).toContain('class="active" href="/books"');
    expect(out).not.toContain('class="active" href="/"');
    nav.path = "/";
    expect(render(<Nav />)).toContain('class="active" href="/"');
    nav.path = "/receipts/abc";
    expect(render(<Nav />)).toContain('class="active" href="/receipts"');
  });
});

describe("Shell", () => {
  it("wraps content with the ENS chip and testnet and mainnet footer rows", () => {
    const out = render(<Shell>page body</Shell>);
    expect(out).toContain("page body");
    expect(out).toContain("vouch.eth");
    expect(out).toContain("Testnet");
    expect(out).toContain("Mainnet");
    expect(out).toContain('href="https://hashscan.io/testnet/account/0.0.11726403"');
    expect(out).toContain('href="https://hashscan.io/mainnet/topic/0.0.10976865"');
    expect(out).toContain('href="https://hashscan.io/mainnet/topic/0.0.10976867"');
    expect(out).toContain('href="https://sepolia.explorer.ens.domains/name/vouch.eth"');
  });
});

describe("CopyButton", () => {
  it("offers a labelled copy action", () => {
    const out = render(<CopyButton text="0xabc" />);
    expect(out).toContain('aria-label="Copy to clipboard"');
    expect(out).toContain(">Copy<");
  });
});
