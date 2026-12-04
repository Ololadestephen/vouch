import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fetchHeadlineFeeds, parseRssItems } from "./feeds.js";

const rss = (items: string[]) => `<?xml version="1.0"?><rss><channel>${items.join("")}</channel></rss>`;
const item = (title: string, link: string, pubDate = "Fri, 04 Dec 2026 10:00:00 GMT") =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${pubDate}</pubDate></item>`;
const sha = (text: string) => `0x${createHash("sha256").update(text).digest("hex")}`;

describe("parseRssItems", () => {
  it("handles CDATA, entities and embedded HTML", () => {
    const xml = rss([
      `<item><title><![CDATA[Hedera <b>HBAR</b> jumps &amp; rallies]]></title><link>https://a.test/1</link><pubDate>Fri, 04 Dec 2026 10:00:00 GMT</pubDate></item>`,
      `<item><title>It&#39;s &quot;big&quot; &lt;news&gt; &#x27;today&#x27;</title><link><![CDATA[https://a.test/2]]></link></item>`,
      `<item><title>No link here</title></item>`,
    ]);
    expect(parseRssItems(xml)).toEqual([
      { title: "Hedera HBAR jumps & rallies", link: "https://a.test/1", publishedAt: "2026-12-04T10:00:00.000Z" },
      { title: "It's \"big\" 'today'", link: "https://a.test/2", publishedAt: null },
    ]);
  });
});

function feedFetch(overrides: Record<string, () => Response> = {}) {
  const calls: { url: string; userAgent: string | null }[] = [];
  const bodies: Record<string, string> = {
    google: rss([item("Hedera HBAR rises", "https://g.test/1"), item("Other story", "https://g.test/2")]),
    coindesk: rss([
      item("Bitcoin slips", "https://c.test/1"),
      item("Hedera council meets", "https://c.test/2"),
      item("HBAR staking grows", "https://c.test/3"),
      item("More hashgraph news", "https://c.test/4"),
      item("Hedera again", "https://c.test/5"),
      item("Hedera sixth", "https://c.test/6"),
    ]),
    cointelegraph: rss([item("Ether news", "https://t.test/1"), item("Solana news", "https://t.test/2"), item("DeFi news", "https://t.test/3"), item("NFT news", "https://t.test/4")]),
  };
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const key = url.includes("google") ? "google" : url.includes("coindesk") ? "coindesk" : "cointelegraph";
    calls.push({ url, userAgent: new Headers(init?.headers).get("User-Agent") });
    return overrides[key]?.() ?? new Response(bodies[key]);
  }) as typeof fetch;
  return { impl, calls, bodies };
}

describe("fetchHeadlineFeeds", () => {
  it("hashes sources and headlines and sends the agent user agent", async () => {
    const { impl, calls, bodies } = feedFetch();
    const { headlines, feeds, failedFeeds } = await fetchHeadlineFeeds("HBAR", impl);
    expect(failedFeeds).toEqual([]);
    expect(feeds.map((f) => f.feed)).toEqual(["google-news", "coindesk", "cointelegraph"]);
    expect(feeds[0]?.sourceHash).toBe(sha(bodies.google ?? ""));
    expect(feeds[0]?.itemCount).toBe(2);
    expect(headlines[0]?.headlineHash).toBe(sha("Hedera HBAR rises|https://g.test/1"));
    expect(calls.every((call) => call.userAgent === "VouchAgent/0.4")).toBe(true);
    expect(calls[0]?.url).toContain("q=Hedera+HBAR");
  });

  it("prefers asset-matching headlines (max 4) and falls back to the top 3 when none match", async () => {
    const { impl } = feedFetch();
    const { headlines } = await fetchHeadlineFeeds("HBAR", impl);
    const byFeed = (name: string) => headlines.filter((h) => h.feed === name).map((h) => h.title);
    expect(byFeed("google-news")).toEqual(["Hedera HBAR rises"]);
    expect(byFeed("coindesk")).toEqual(["Hedera council meets", "HBAR staking grows", "More hashgraph news", "Hedera again"]);
    expect(byFeed("cointelegraph")).toEqual(["Ether news", "Solana news", "DeFi news"]);

    const btc = await fetchHeadlineFeeds("BTC", feedFetch().impl);
    expect(btc.headlines.filter((h) => h.feed === "coindesk").map((h) => h.title)).toEqual(["Bitcoin slips"]);
  });

  it("survives failing feeds and records them", async () => {
    const { impl } = feedFetch({
      coindesk: () => new Response("boom", { status: 500 }),
      cointelegraph: () => new Response("<rss></rss>"),
    });
    const { headlines, feeds, failedFeeds } = await fetchHeadlineFeeds("HBAR", impl);
    expect(feeds.map((f) => f.feed)).toEqual(["google-news"]);
    expect(headlines).toHaveLength(1);
    expect(failedFeeds.map((f) => [f.source, f.error])).toEqual([
      ["coindesk", "HTTP 500"],
      ["cointelegraph", "feed had no items"],
    ]);
  });
});
