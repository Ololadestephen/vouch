import { serve } from "@hono/node-server";
import { createAgentApp } from "./app.js";
import { createHederaX402Middleware } from "./chains/hedera/x402.js";
import { loadConfig } from "./config.js";

const config = loadConfig();

if (!config.agentAccountId) {
  console.error("AGENT_ACCOUNT_ID is not set. Run `pnpm keygen`, fund the printed EVM addresses, then `pnpm bootstrap:hedera`.");
  process.exit(1);
}

const app = createAgentApp({
  config,
  x402Middleware: createHederaX402Middleware({
    blocky402Url: config.blocky402Url,
    agentAccountId: config.agentAccountId,
    usdcTokenId: config.usdcTokenId,
    priceUsdcAtomic: config.priceUsdcAtomic,
    network: config.network,
  }),
});

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Vouch agent (M1) listening on http://localhost:${info.port} for ${config.network}`);
});
