import { serve } from "@hono/node-server";
import { loadConfig } from "./config.js";
import { createAgentRuntime } from "./runtime.js";

const config = loadConfig();
const runtime = createAgentRuntime(config);

serve({ fetch: runtime.app.fetch, port: config.port }, (info) => {
  console.log(`Vouch agent (M3) listening on http://localhost:${info.port} for ${config.network}`);
});

async function shutdown(): Promise<void> {
  await runtime.books.flushLedger().catch((error: unknown) => {
    console.error("final ledger flush failed:", error instanceof Error ? error.message : error);
  });
  runtime.close();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
