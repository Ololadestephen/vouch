import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { createVouchClient } from "./index.js";
import { createVouchMcpServer } from "./mcp.js";

async function connect(respond: (url: string) => Response) {
  const calls: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    calls.push(String(input));
    return respond(String(input));
  }) as typeof fetch;
  const server = createVouchMcpServer(createVouchClient({ baseUrl: "http://x", fetch: fetchImpl }));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return { client, calls };
}

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0]?.text ?? "";

describe("vouch MCP server", () => {
  it("lists the four tools", async () => {
    const { client } = await connect(() => new Response("{}"));
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "vouch_get_books",
      "vouch_get_price",
      "vouch_get_signal",
      "vouch_verify_receipt",
    ]);
  });

  it("calls the matching endpoints and returns JSON text", async () => {
    const { client, calls } = await connect(() => new Response(JSON.stringify({ ok: true, valid: true })));
    const price = await client.callTool({ name: "vouch_get_price", arguments: { pair: "BTC-USD", toleranceBps: 100 } });
    expect(JSON.parse(textOf(price))).toMatchObject({ ok: true });
    await client.callTool({ name: "vouch_get_price", arguments: {} });
    await client.callTool({ name: "vouch_get_signal", arguments: { asset: "BTC" } });
    await client.callTool({ name: "vouch_get_signal", arguments: {} });
    const verify = await client.callTool({ name: "vouch_verify_receipt", arguments: { receiptId: "abc" } });
    expect(JSON.parse(textOf(verify)).valid).toBe(true);
    await client.callTool({ name: "vouch_get_books", arguments: {} });
    expect(calls).toEqual([
      "http://x/v1/price?pair=BTC-USD&toleranceBps=100",
      "http://x/v1/price?pair=HBAR-USDC",
      "http://x/v1/signal?asset=BTC",
      "http://x/v1/signal?asset=HBAR",
      "http://x/v1/receipt/abc/verify",
      "http://x/v1/books",
    ]);
  });

  it("returns a graceful tool error on HTTP 402 without wallet credentials", async () => {
    const { client } = await connect(() => new Response("{}", { status: 402 }));
    const result = await client.callTool({ name: "vouch_get_price", arguments: {} });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/accountId, privateKey/);
    const after = await client.callTool({ name: "vouch_verify_receipt", arguments: { receiptId: "x" } });
    expect(after.isError).toBe(true);
  });

  it("rejects invalid arguments", async () => {
    const { client } = await connect(() => new Response("{}"));
    const result = await client.callTool({ name: "vouch_get_price", arguments: { pair: "ETH-USD" } }).catch((e: unknown) => e);
    const failed = result instanceof Error || (result as { isError?: boolean }).isError === true;
    expect(failed).toBe(true);
  });
});
