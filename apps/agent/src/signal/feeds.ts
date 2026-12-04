import { createHash } from "node:crypto";
import type {
  FailedSignalSource,
  HeadlineFeedResult,
  SignalHeadline,
  SupportedSignalAsset,
} from "./types.js";

const FEED_TIMEOUT_MS = 4000;
const USER_AGENT = "VouchAgent/0.4";
const MAX_MATCHING_HEADLINES = 4;
const FALLBACK_HEADLINES = 3;

const KEYWORDS: Record<SupportedSignalAsset, string[]> = {
  HBAR: ["hedera", "hbar", "hashgraph"],
  BTC: ["bitcoin", "btc"],
};

const FEEDS: { name: string; url: (asset: SupportedSignalAsset) => string }[] = [
  {
    name: "google-news",
    url: (asset) =>
      `https://news.google.com/rss/search?q=${asset === "HBAR" ? "Hedera+HBAR" : "Bitcoin+BTC"}&hl=en-US&gl=US&ceid=US:en`,
  },
  { name: "coindesk", url: () => "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { name: "cointelegraph", url: () => "https://cointelegraph.com/rss" },
];

export type RssItem = { title: string; link: string; publishedAt: string | null };

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
};

function cleanText(raw: string): string {
  const unwrapped = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const decoded = unwrapped.replace(/&(?:amp|lt|gt|quot|#39|#x27);/g, (entity) => ENTITIES[entity] ?? entity);
  return decoded.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function tagText(block: string, tag: string): string {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  return match?.[1] === undefined ? "" : cleanText(match[1]);
}

export function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  for (const match of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)) {
    const block = match[1] ?? "";
    const title = tagText(block, "title");
    const link = tagText(block, "link");
    if (!title || !link) continue;
    const published = Date.parse(tagText(block, "pubDate"));
    items.push({ title, link, publishedAt: Number.isNaN(published) ? null : new Date(published).toISOString() });
  }
  return items;
}

const sha256 = (text: string): string => `0x${createHash("sha256").update(text).digest("hex")}`;

function pickHeadlines(items: RssItem[], asset: SupportedSignalAsset): RssItem[] {
  const keywords = KEYWORDS[asset];
  const matching = items.filter((item) => keywords.some((keyword) => item.title.toLowerCase().includes(keyword)));
  return matching.length > 0 ? matching.slice(0, MAX_MATCHING_HEADLINES) : items.slice(0, FALLBACK_HEADLINES);
}

async function fetchFeed(
  feed: (typeof FEEDS)[number],
  asset: SupportedSignalAsset,
  fetchImpl: typeof fetch,
): Promise<{ result: HeadlineFeedResult; headlines: SignalHeadline[] } | FailedSignalSource> {
  const fetchedAt = new Date().toISOString();
  const url = feed.url(asset);
  try {
    const response = await fetchImpl(url, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    const items = parseRssItems(xml);
    if (items.length === 0) throw new Error("feed had no items");
    return {
      result: { feed: feed.name, url, fetchedAt, sourceHash: sha256(xml), itemCount: items.length },
      headlines: pickHeadlines(items, asset).map((item) => ({
        feed: feed.name,
        title: item.title,
        link: item.link,
        publishedAt: item.publishedAt,
        headlineHash: sha256(`${item.title}|${item.link}`),
      })),
    };
  } catch (error) {
    return { source: feed.name, error: error instanceof Error ? error.message : String(error), fetchedAt };
  }
}

export async function fetchHeadlineFeeds(
  asset: SupportedSignalAsset,
  fetchImpl: typeof fetch = fetch,
): Promise<{ headlines: SignalHeadline[]; feeds: HeadlineFeedResult[]; failedFeeds: FailedSignalSource[] }> {
  const results = await Promise.all(FEEDS.map((feed) => fetchFeed(feed, asset, fetchImpl)));
  const headlines: SignalHeadline[] = [];
  const feeds: HeadlineFeedResult[] = [];
  const failedFeeds: FailedSignalSource[] = [];
  for (const result of results) {
    if ("error" in result) {
      failedFeeds.push(result);
    } else {
      feeds.push(result.result);
      headlines.push(...result.headlines);
    }
  }
  return { headlines, feeds, failedFeeds };
}
