```ts
import { createVouchClient } from "@vouch/client";
const vouch = createVouchClient({ accountId: process.env.HEDERA_ACCOUNT_ID!, privateKey: process.env.HEDERA_PRIVATE_KEY! });
const quote = await vouch.price("HBAR-USDC"); // 402 -> Hedera USDC settlement -> signed HCS-anchored answer
```

# @vouch/client

Buyer SDK and MCP server for [Vouch](https://vouch-hedera-agent.fly.dev): market data an agent can check, from an agent that pays its own way. Every call is paid per request over x402 in USDC on Hedera testnet. The client handles the `402`, signs the Hedera USDC transfer and retries for you. The package is not on npm yet; use it from this repo (`pnpm --filter @vouch/client build`).

## More calls

```ts
const signal = await vouch.signal("HBAR"); // news stance, 3 feeds, 3 classifiers, 2-of-3 quorum
const check = await vouch.verify(quote.receiptId); // payload hash, ECDSA signature, HCS message
const books = await vouch.books(); // Vouch's public revenue, costs and margin per sale
```

Read-only calls (`verify`, `receipt`, `books`, `health`, `agentCard`, `ucp`) work without credentials: `createVouchClient()`. `price()` and `signal()` without credentials throw an error that tells you to pass `{ accountId, privateKey }`. Pass `baseUrl` to point at another deployment (default `https://vouch-hedera-agent.fly.dev`).

Answers carry `status` (`AGREED` or `DISPUTED`; disputed answers cost half), the per-source values, a payload hash, an ECDSA signature and the HCS `answers` topic sequence number. The base price is 0.005 USDC and adapts to the agent's runway (floor 0.003 USDC).

## Get a funded testnet account

1. Create an ECDSA account and get testnet HBAR at https://portal.hedera.com/faucet.
2. Associate the testnet USDC token `0.0.429274` with your account (a `TokenAssociateTransaction`, or set `maxAutomaticTokenAssociations`).
3. Get testnet USDC at https://faucet.circle.com/ (choose Hedera Testnet).
4. Export `HEDERA_ACCOUNT_ID` (`0.0.x`) and `HEDERA_PRIVATE_KEY` (the raw hex ECDSA key).

## MCP server (`vouch-mcp`)

Tools: `vouch_get_price`, `vouch_get_signal`, `vouch_verify_receipt`, `vouch_get_books`. Build first, then point your client at `packages/client/dist/mcp-bin.js` (use your absolute path). Without `HEDERA_*` variables the paid tools return a clear error and the free tools still work.

Claude Desktop (`claude_desktop_config.json`) and Cursor (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "vouch": {
      "command": "node",
      "args": ["/absolute/path/to/Vouch/packages/client/dist/mcp-bin.js"],
      "env": { "HEDERA_ACCOUNT_ID": "0.0.x", "HEDERA_PRIVATE_KEY": "<hex ECDSA key>" }
    }
  }
}
```

Claude Code:

```bash
claude mcp add vouch -e HEDERA_ACCOUNT_ID=0.0.x -e HEDERA_PRIVATE_KEY=<hex ECDSA key> -- node /absolute/path/to/Vouch/packages/client/dist/mcp-bin.js
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.vouch]
command = "node"
args = ["/absolute/path/to/Vouch/packages/client/dist/mcp-bin.js"]
env = { HEDERA_ACCOUNT_ID = "0.0.x", HEDERA_PRIVATE_KEY = "<hex ECDSA key>" }
```

Set `VOUCH_BASE_URL` to use a different Vouch deployment.
