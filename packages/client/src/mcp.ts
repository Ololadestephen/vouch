import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { VouchClient } from "./index.js";

const PAIRS = ["HBAR-USDC", "BTC-USD"] as const;
const ASSETS = ["HBAR", "BTC"] as const;

async function respond(run: () => Promise<unknown>) {
  try {
    return { content: [{ type: "text" as const, text: JSON.stringify(await run(), null, 2) }] };
  } catch (error) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: error instanceof Error ? error.message : String(error) }],
    };
  }
}

export function createVouchMcpServer(client: VouchClient): McpServer {
  const server = new McpServer({ name: "vouch", version: "0.2.0" });

  server.registerTool(
    "vouch_get_price",
    {
      description:
        "Get a verified multi-source price (median of up to five independent sources, signed and anchored on Hedera). Paid over x402.",
      inputSchema: {
        pair: z.enum(PAIRS).default("HBAR-USDC"),
        toleranceBps: z.number().int().min(1).max(1000).optional(),
      },
    },
    ({ pair, toleranceBps }) => respond(() => client.price(pair, { toleranceBps })),
  );

  server.registerTool(
    "vouch_get_signal",
    {
      description:
        "Get a verified news sentiment signal (three headline feeds, three independent classifiers, 2-of-3 quorum). Paid over x402.",
      inputSchema: { asset: z.enum(ASSETS).default("HBAR") },
    },
    ({ asset }) => respond(() => client.signal(asset)),
  );

  server.registerTool(
    "vouch_verify_receipt",
    {
      description: "Verify a past Vouch answer: payload hash, ECDSA signature and the Hedera HCS message.",
      inputSchema: { receiptId: z.string().min(1) },
    },
    ({ receiptId }) => respond(() => client.verify(receiptId)),
  );

  server.registerTool(
    "vouch_get_books",
    { description: "Read Vouch's public books: revenue, costs, margin per sale and the pricing rule." },
    () => respond(() => client.books()),
  );

  return server;
}
