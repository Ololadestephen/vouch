import { serve } from "@hono/node-server";
import { loadConfig } from "./config.js";
import { createAgentRuntime } from "./runtime.js";

const config = loadConfig();
const runtime = createAgentRuntime(config);

serve({ fetch: runtime.app.fetch, port: config.port }, (info) => {
  console.log(`Vouch agent (M2) listening on http://localhost:${info.port} for ${config.network}`);
});

process.on("SIGTERM", () => {
  runtime.close();
  process.exit(0);
});
