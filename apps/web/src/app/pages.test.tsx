import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../lib/api";
import { books, identity, mainnetReceipt, priceReceipt, priceRow, signalReceipt, signalRow, tachi, trackRecord } from "../test-support/fixtures";
import AgentPage from "./agent/page";
import AgentLoading from "./agent/loading";
import BooksLoading from "./books/loading";
import BooksPage from "./books/page";
import Docs from "./docs/page";
import DocsLoading from "./docs/loading";
import ErrorBoundary from "./error";
import Loading from "./loading";
import NotFound from "./not-found";
import Overview from "./page";
import ReceiptPage from "./receipts/[id]/page";
import ReceiptLoading from "./receipts/[id]/loading";
import Receipts from "./receipts/page";
import ReceiptsLoading from "./receipts/loading";

vi.mock("next/navigation", () => ({ usePathname: () => "/", useSearchParams: () => new URLSearchParams("") }));
vi.mock("../lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/api")>()),
  getBooks: vi.fn(),
  getReceipts: vi.fn(),
  getReceipt: vi.fn(),
  getTrackRecord: vi.fn(),
  getTachiBooks: vi.fn(),
  getIdentity: vi.fn(),
  getHealth: vi.fn(),
}));

const m = vi.mocked(api);
const render = async (el: Promise<React.ReactElement> | React.ReactElement) => renderToStaticMarkup(await el);

beforeEach(() => {
  vi.resetAllMocks();
  m.getBooks.mockResolvedValue(books);
  m.getReceipts.mockResolvedValue([priceRow, signalRow]);
  m.getTrackRecord.mockResolvedValue(trackRecord);
  m.getTachiBooks.mockResolvedValue(tachi);
  m.getIdentity.mockResolvedValue(identity);
  m.getHealth.mockResolvedValue(null);
});

describe("Overview page", () => {
  it("shows the testnet view by default", async () => {
    const out = await render(Overview({ searchParams: Promise.resolve({}) }));
    expect(m.getBooks).toHaveBeenCalledWith("testnet");
    expect(m.getReceipts).toHaveBeenCalledWith({ limit: 15, network: "testnet" });
    expect(out).toContain("Net outside profit · Hedera testnet");
    expect(out).toContain("$0.4717");
    expect(out).toContain('href="/receipts"');
    expect(out).toContain("Live answers");
    expect(out).toContain("Track record");
    expect(out).toContain("Try it");
  });

  it("switches every part to mainnet", async () => {
    const out = await render(Overview({ searchParams: Promise.resolve({ network: "mainnet" }) }));
    expect(m.getBooks).toHaveBeenCalledWith("mainnet");
    expect(m.getReceipts).toHaveBeenCalledWith({ limit: 15, network: "mainnet" });
    expect(out).toContain("Net outside profit · Hedera mainnet");
    expect(out).toContain('href="/books?network=mainnet"');
    expect(out).toContain('href="/receipts?network=mainnet"');
  });

  it("treats any other network value as testnet", async () => {
    await render(Overview({ searchParams: Promise.resolve({ network: "bogus" }) }));
    expect(m.getBooks).toHaveBeenCalledWith("testnet");
  });

  it("keeps the switch and says so when books are unavailable", async () => {
    m.getBooks.mockResolvedValue(null);
    const mainnet = await render(Overview({ searchParams: Promise.resolve({ network: "mainnet" }) }));
    expect(mainnet).toContain("Mainnet books are unavailable right now.");
    expect(mainnet).toContain("Hedera testnet");
    const testnet = await render(Overview({ searchParams: Promise.resolve({}) }));
    expect(testnet).toContain("The books are unavailable right now because the agent is unreachable.");
  });
});

describe("Books page", () => {
  it("renders chart, ledger, rail and disclosures for testnet", async () => {
    const out = await render(BooksPage({ searchParams: Promise.resolve({}) }));
    expect(m.getTachiBooks).toHaveBeenCalled();
    expect(out).toContain("Cumulative revenue vs costs");
    expect(out).toContain('id="ledger"');
    expect(out).toContain("All figures");
    expect(out).toContain("Margin per sale (2 sales)");
    expect(out).toContain('id="tachi"');
    expect(out).toContain('href="https://hashscan.io/testnet/topic/0.0.11726426"');
    expect(out).toContain("/v1/books.csv");
    expect(out).not.toContain("network=mainnet\">Export");
  });

  it("is mainnet-only: badge, CSV link and no Tachi", async () => {
    const out = await render(BooksPage({ searchParams: Promise.resolve({ network: "mainnet" }) }));
    expect(m.getBooks).toHaveBeenCalledWith("mainnet");
    expect(m.getTachiBooks).not.toHaveBeenCalled();
    expect(out).toContain("Hedera mainnet");
    expect(out).toContain("/v1/books.csv?network=mainnet");
    expect(out).not.toContain('id="tachi"');
  });

  it("explains unavailable books per network", async () => {
    m.getBooks.mockResolvedValue(null);
    expect(await render(BooksPage({ searchParams: Promise.resolve({ network: "mainnet" }) }))).toContain("Mainnet books are unavailable right now.");
    expect(await render(BooksPage({ searchParams: Promise.resolve({}) }))).toContain("unreachable");
  });
});

describe("Receipts page", () => {
  it("keeps GET filter semantics and the clear link", async () => {
    const out = await render(Receipts({ searchParams: Promise.resolve({ endpoint: "/v1/price", status: "AGREED", buyer: " 0.0.5 " }) }));
    expect(m.getReceipts).toHaveBeenCalledWith({ endpoint: "/v1/price", status: "AGREED", buyer: "0.0.5", limit: 100, network: "testnet" });
    expect(out).toContain('method="get"');
    expect(out).toContain('action="/receipts"');
    expect(out).toContain('href="/receipts">Clear');
    expect(out).toContain("Answers");
    expect(out).toContain('value="AGREED" selected');
  });

  it("carries the mainnet network through the form and clear link", async () => {
    const out = await render(Receipts({ searchParams: Promise.resolve({ network: "mainnet" }) }));
    expect(out).toContain('type="hidden" name="network" value="mainnet"');
    expect(out).toContain('href="/receipts?network=mainnet">Clear');
  });
});

describe("Receipt page", () => {
  const page = (id: string) => render(ReceiptPage({ params: Promise.resolve({ id }) }));

  it("renders a price receipt with its proof chain, sources and raw proof", async () => {
    m.getReceipt.mockResolvedValue(priceReceipt);
    const out = await page("price-1");
    expect(m.getReceipt).toHaveBeenCalledWith("price-1");
    expect(out).toContain("/v1/price");
    expect(out).toContain("0.04835");
    expect(out).toContain("Hedera testnet");
    expect(out).toContain("Proof chain");
    expect(out).toContain("Verify in browser");
    expect(out).toContain("OUTLIER");
    expect(out).toContain("Raw proof");
  });

  it("shows the mainnet notice and badge", async () => {
    m.getReceipt.mockResolvedValue(mainnetReceipt);
    const out = await page("main-1");
    expect(out).toContain("Hedera mainnet");
    expect(out).toContain("oracle7.lien.eth is testnet-only");
  });

  it("renders a signal receipt with votes and headlines but no price notice", async () => {
    m.getReceipt.mockResolvedValue(signalReceipt);
    const out = await page("signal-1");
    expect(out).toContain("neutral 72%");
    expect(out).toContain("Classifier votes");
    expect(out).toContain("Headlines (1)");
  });

  it("says when the receipt cannot be found", async () => {
    m.getReceipt.mockResolvedValue(null);
    const out = await page("nope");
    expect(out).toContain("Receipt not found");
    expect(out).toContain("nope");
    expect(out).toContain('href="/receipts"');
  });
});

describe("Agent page", () => {
  it("assembles identity, mainnet, policy, directories, Tachi and health", async () => {
    m.getReceipts.mockResolvedValue([priceRow]);
    const out = await render(AgentPage());
    expect(out).toContain("vouch.eth");
    expect(out).toContain("Hedera mainnet");
    expect(out).toContain("Policy and data sources");
    expect(out).toContain("Discoverability");
    expect(out).toContain("Tachi Signet");
    expect(out).toContain("Live health");
    expect(out).toContain("✗ UNREACHABLE");
    expect(out).toContain("Hedera mainnet (chain 295) · USDC 0.0.456858");
  });

  it("degrades when the identity is unavailable", async () => {
    m.getIdentity.mockResolvedValue(null);
    m.getTachiBooks.mockResolvedValue(null);
    const out = await render(AgentPage());
    expect(out).toContain("The identity record is unavailable right now because the agent is unreachable.");
    expect(out).not.toContain("Tachi Signet");
  });
});

describe("Docs page", () => {
  it("documents both networks, endpoints and where to find Vouch", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ currentBasePriceAtomic: "3000" }) }));
    const out = await render(Docs());
    expect(out).toContain("Docs · Hedera testnet + mainnet");
    expect(out).toContain("Current base price: 3000 atomic USDC (0.003 USDC)");
    expect(out).toContain("GET /v1/books?network=testnet|mainnet");
    expect(out).toContain("GET /v1/track-record");
    expect(out).toContain("hedera:mainnet USDC 0.0.456858");
    expect(out).toContain("https://api.blocky402.com/discovery/resources");
    expect(out).toContain("no canonical ERC-8004 registry on Hedera mainnet yet");
    expect(out).toContain("https://hashscan.io/mainnet/account/0.0.10976861");
    vi.unstubAllGlobals();
  });

  it("says the live price is unavailable when /health fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("down")));
    expect(await render(Docs())).toContain("Live price unavailable right now; see /health.");
    vi.unstubAllGlobals();
  });
});

describe("static pages", () => {
  it("renders the 404 and error boundary with ways out", () => {
    const nf = renderToStaticMarkup(<NotFound />);
    expect(nf).toContain("Page not found");
    expect(nf).toContain('href="/docs"');
    const err = renderToStaticMarkup(<ErrorBoundary error={new Error("x")} reset={() => undefined} />);
    expect(err).toContain("Something went wrong");
    expect(err).toContain("Try again");
    expect(err).toContain('href="/"');
  });

  it("renders a loading skeleton for every route", () => {
    for (const Skeleton of [Loading, BooksLoading, ReceiptsLoading, ReceiptLoading, AgentLoading, DocsLoading]) {
      const out = renderToStaticMarkup(<Skeleton />);
      expect(out).toContain('aria-busy="true"');
      expect(out).toContain('class="sk"');
    }
  });
});
