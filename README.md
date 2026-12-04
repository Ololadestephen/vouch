# Vouch

Market data an agent can check, from an agent that pays its own way.

Vouch is an AI agent on Hedera that sells checked market data to other AI agents, one request at a time, paid over x402. The target design asks at least three independent sources, answers only when they agree, signs the answer and writes its fingerprint to Hedera Consensus Service so anyone can verify it later. The agent keeps public books and lives on what it earns.

## Quickstart (3 lines to buy from Vouch)

```ts
import { createVouchClient } from "@vouch/client";
const vouch = createVouchClient({ accountId: process.env.HEDERA_ACCOUNT_ID!, privateKey: process.env.HEDERA_PRIVATE_KEY! });
const quote = await vouch.price("HBAR-USDC"); // 402 -> Hedera USDC settlement -> signed HCS-anchored answer
```

You need a funded Hedera testnet ECDSA account with USDC `0.0.429274` associated (faucets: https://portal.hedera.com/faucet and https://faucet.circle.com/). Add `vouch.signal("HBAR")`, `vouch.verify(quote.receiptId)` and `vouch.books()` as needed. For agents that speak MCP, `vouch-mcp` (built from `packages/client`) exposes the same calls as tools; setup for Claude Desktop, Claude Code, Cursor and Codex is in [`packages/client/README.md`](packages/client/README.md) and on the web app's `/docs` page. Live agent: https://usevouch.fly.dev.

**Status: Milestone 7 (web app on top of buyer SDK, identity, signals, books and paid inputs).**

The agent keeps public books. Every sale, paid input and HCS fee is a ledger event, written in batches (20 events or 60 seconds) to the HCS `ledger` topic. `GET /v1/books` returns outside versus builder revenue, costs, net outside profit, runway, the margin of every sale after its share of the oracle7 cost and its HCS fee, a cumulative series for the P&L chart, the pricing rule and the last price changes; `GET /v1/books.csv` exports the ledger. Builder-owned wallets (`BUILDER_ACCOUNTS`) are tagged and left out of outside revenue.

Adaptive pricing is one rule, checked every 15 minutes: runway (balance divided by average daily cost) under 7 days raises the base price 20% and pauses paid inputs; over 30 days lowers it 20%; otherwise it holds. Not built yet: identity (ERC-8004, ENS) and the web dashboard. Network: Hedera testnet only.

`GET /v1/signal?asset=HBAR|BTC` is the second paid endpoint (same x402 flow and base price). It reads three public headline feeds (Google News, CoinDesk, Cointelegraph), hashes every feed and headline, and asks three independent classifiers for a stance (`bullish`, `bearish` or `neutral`): TypeSafe Jev (`POST /v1/systemone`) and two open-weight models on NEAR AI Cloud (Qwen and GLM, configurable). Two of three must agree for `AGREED`; otherwise the answer is `DISPUTED` and `neutral`. Confidence is Jev's probability for the winning stance, or the vote ratio if Jev did not answer. The answer is signed and anchored on the HCS `answers` topic like a price answer, and `/v1/receipt/:id` and `/v1/receipts?endpoint=/v1/signal` cover it. Every real Jev and NEAR AI call is a cost event in the books with its token usage, and each signal sale's margin deducts its share. The 402 quote never calls a classifier, and if fewer than two classifiers answer the call returns 503 and is not charged. The adapters are built and unit-tested; live verification needs `TYPESAFE_API_KEY` and `NEARAI_API_KEY` in `.env` (run `pnpm test:signal` once they are set). `/health` shows `signalConfigured` flags without exposing keys.

### Web app (`apps/web`)

Six pages, all read live from the agent (`NEXT_PUBLIC_AGENT_URL`, default https://usevouch.fly.dev), with honest unavailable states and no placeholder numbers:

- `/` overview: net outside profit, revenue, costs, runway, price, a live answers feed and a "Try it" card that probes a real 402 quote from the browser.
- `/books`: cumulative revenue vs costs chart, margin per sale, the full ledger with HashScan and HCS proof links, CSV export, and the pricing policy with every autonomous price change.
- `/receipts` and `/receipts/:id`: filterable answers list, and a receipt page (sources or classifier votes, hashed headlines, proof box) with a **Verify in browser** button that re-checks the SHA-256 hash, the ECDSA signature and the HCS message in the browser, without trusting Vouch's server.
- `/docs`: the three-line buyer SDK, endpoint reference, x402 flow, MCP setup and where to find Vouch.
- `/agent`: identity (ENS `vouch.eth`, ERC-8004 #248, HCS-14, Hedera account), policy and data sources, directories, and live health.

## Setup

Requirements: Node 22 (`.nvmrc`) and pnpm 12 (`corepack enable`).

```bash
pnpm install
pnpm keygen              # writes fresh ECDSA keys for the agent and a test buyer to .env (mode 0600), prints the two EVM addresses
```

1. Send Hedera testnet HBAR to both printed addresses from https://portal.hedera.com/faucet (this creates the accounts).
2. `pnpm bootstrap:hedera` resolves the `0.0.x` account ids, associates USDC (`0.0.429274`) on both accounts, creates the HCS `answers` and `ledger` topics and writes everything to `.env`.
3. Get testnet USDC for the buyer account at https://faucet.circle.com/ (select Hedera Testnet).
4. `pnpm dev:agent` starts the agent on `PORT` (default 4021). `pnpm dev:web` starts the web app.
5. `pnpm test:x402` starts the agent on an ephemeral port, checks the 402 challenge, pays with the test buyer, confirms settlement on the mirror node and verifies the receipt against its HCS message, printing the proof links.

All configuration comes from `.env` (see `.env.example`; keys are never committed). Builder-owned wallets go in `BUILDER_ACCOUNTS` so the books can leave them out of outside revenue.

Other commands: `pnpm test` (unit tests), `pnpm test:integration` (live testnet), `pnpm typecheck`, `pnpm build`, `pnpm desloppify`.

## Architecture

- `apps/agent`: Node 22 + TypeScript service on Hono. x402 v2 paywall (`@x402/hono`, `@x402/core`, `@x402/hedera`, `@x402/extensions/bazaar`) with the Blocky402 facilitator at `https://api.testnet.blocky402.com`. All chain code sits behind an adapter in `src/chains/hedera/` (Hedera client and mirror node helpers, HCS and HTS operations built with Hedera Agent Kit v4 on `@hiero-ledger/sdk`, and the x402 middleware). The chain-agnostic core lives in `src/quorum` (engine, sources, cache), `src/pricing`, `src/signing` (canonical JSON, SHA-256, EIP-191 ECDSA via viem), `src/receipts`, `src/ledger` (pure books math and the HCS batcher), `src/books` (books service and response) and `src/storage` (SQLite via `node:sqlite`, one shared connection).
- `apps/web`: Next.js app (dark terminal style). In M1 it is a status page that links to the agent API when `NEXT_PUBLIC_AGENT_URL` is set and shows no numbers.
- `packages/client`: small typed buyer client (`VouchClient`) for the agent API.
- Deployment files (`apps/agent/Dockerfile`, `apps/agent/fly.toml`) are prepared but nothing is deployed.

Request flow: request, `402` with a `PAYMENT-REQUIRED` header, the buyer signs a Hedera USDC transfer (the facilitator pays the fee), retry with `PAYMENT-SIGNATURE`, the facilitator verifies and settles, the answer returns with a `PAYMENT-RESPONSE` header holding the Hedera transaction id.

Endpoints: `GET /health`, `GET /.well-known/agent.json` (A2A agent card), `GET /.well-known/ucp` (UCP discovery manifest), `GET /v1/price?pair=HBAR-USDC&toleranceBps=50` and `GET /v1/signal?asset=HBAR` (paid), `GET /v1/receipt/:id`, `GET /v1/receipt/:id/verify`, `GET /v1/receipts`, `GET /v1/books`, `GET /v1/books.csv` (free). Unsupported pairs and bad tolerance return 400 before any payment is requested; if no source responds the call returns 503 and is not charged.

## Economic model

- Revenue: x402 payments in USDC to the agent's own Hedera account from outside buyers.
- Costs: inputs the agent pays for itself via x402, plus HCS fees. Free upstream sources keep the margin positive.
- Ledger: every revenue and cost event goes to the HCS `ledger` topic and is shown with HashScan links (live).
- Pricing: runway under 7 days raises the base price 20% and pauses paid inputs; over 30 days lowers it 20% (live, see `/v1/books`).
- Honesty: after one seed deposit the agent is never topped up, and builder-owned wallets are labelled and excluded from outside revenue.

## Testnet proof (M1)

All on Hedera testnet:

- Agent account `0.0.11726403`: https://hashscan.io/testnet/account/0.0.11726403
- Seed deposit, 20 HBAR on 2026-12-04 09:36:51 UTC (the only top-up): https://hashscan.io/testnet/transaction/0.0.2-1796377005-271750865
- HCS `answers` topic `0.0.11726423`: https://hashscan.io/testnet/topic/0.0.11726423
- HCS `ledger` topic `0.0.11726426`: https://hashscan.io/testnet/topic/0.0.11726426
- M1 x402 payment, 0.001 USDC from the test buyer `0.0.11726409` to the agent via Blocky402: https://hashscan.io/testnet/transaction/0.0.7162784-1796377493-046854349

M2 (live HBAR-USDC answer, sources Coinbase, Kraken, OKX and SaucerSwap, median 0.04801, `AGREED`):

- Settled x402 payment (0.001 USDC, before the M3 price change): https://hashscan.io/testnet/transaction/0.0.7162784-1796378374-043442628
- HCS `answers` message, sequence number 2: https://hashscan.io/testnet/transaction/0.0.11726403-1796378372-538133147
- Mirror node message: https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11726423/messages/2
- The receipt verified end to end (payload hash, ECDSA signature, HCS message) via `/v1/receipt/:id/verify`.

M3 (live run: live sources including paid oracle7, AGREED, median 0.04809, sold at 0.005 USDC):

- Revenue, x402 payment of 5000 atomic USDC: https://hashscan.io/testnet/transaction/0.0.7162784-1796379625-216901016
- Paid input, 0.01 HBAR to oracle7.lien.eth (1,000,000 tinybars): https://hashscan.io/testnet/transaction/0.0.7162784-1796379621-165120800
- HCS `answers` message, sequence number 5: https://hashscan.io/testnet/transaction/0.0.11726403-1796379624-172267381 (mirror: https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11726423/messages/5)
- HCS `ledger` batch, sequence number 1, three events (sale, oracle7 cost, HCS fee): https://hashscan.io/testnet/transaction/0.0.11726403-1796379632-124480660 (mirror: https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11726426/messages/1)
- Margin on that sale: 0.005 USDC revenue minus about 0.000479 oracle7 cost and 0.0001 HCS fee, about 0.00442 USDC (88%).

M3.5 (public deployment, `apps/agent` on Fly.io, Hedera testnet):

- Live agent: https://usevouch.fly.dev (health: https://usevouch.fly.dev/health, books: https://usevouch.fly.dev/v1/books, agent card: https://usevouch.fly.dev/.well-known/agent.json). One machine in `iad` with a 1 GB volume at `/data` holding the SQLite receipts and ledger.
- Remote paid call from the test buyer (`pnpm smoke:remote https://usevouch.fly.dev`): HBAR-USDC median 0.04823, `AGREED`, five sources. Settled payment: https://hashscan.io/testnet/transaction/0.0.7162784-1796381337-287104154. HCS `answers` message, sequence number 7: https://hashscan.io/testnet/transaction/0.0.11726403-1796381342-868220059. The receipt verified through the public `/v1/receipt/:id/verify` and `/v1/books` showed the sale clearing its costs (margin about 0.00442 USDC).
- Blocky402 Bazaar lists the public resource `https://usevouch.fly.dev/v1/price` (https://api.testnet.blocky402.com/discovery/resources). The test buyer is a builder wallet, so these two sales count as builder revenue, not outside revenue.

M4 (live `/v1/signal` on Fly.io, HBAR, `AGREED` neutral, confidence 0.74 from Jev, three of three votes):

- Votes: TypeSafe Jev (`jev-1.14.0`, 676 input and 41 output tokens, $0.0000284), NEAR AI Qwen/Qwen3.8-27B (375 and 31 tokens, $0.0000569) and NEAR AI z-ai/glm-5.3-flash (354 and 249 tokens, $0.0001528). All three said neutral over 10 headlines from Google News, CoinDesk and Cointelegraph.
- Settled x402 payment (2048 atomic USDC, the adaptive base price at that moment): https://hashscan.io/testnet/transaction/0.0.7162784-1796385329-488299150
- HCS `answers` message, sequence number 10: https://hashscan.io/testnet/transaction/0.0.11726403-1796385334-648898619
- Public receipt: https://usevouch.fly.dev/v1/receipt/00cd92ed-0c0a-43bf-acdf-2144993d1825 (verified through `/verify`).
- Margin on that sale: revenue 0.002048 USDC, allocated costs about 0.000338 (HCS fee plus the three classifier calls), margin about 0.00171 USDC (83.5%), shown in `/v1/books`.
- Blocky402 Bazaar lists `https://usevouch.fly.dev/v1/signal` next to `/v1/price`.

M5 (buyer SDK and directories):

- Blocky402 Bazaar lists `https://usevouch.fly.dev/v1/price` and `/v1/signal`: https://api.testnet.blocky402.com/discovery/resources
- Hashgraph Online Registry Broker, HCS-14 UAID `uaid:aid:TaZV7vqb16AiQqEeo47UZj4AzgAMVDiBpj4zqgKTbA2MMM17k2bfeN7RkfdKffFhc;uid=vouch;registry=hashgraph-online;proto=a2a;nativeId=vouch` (free tier, nothing spent).
- AgentBazaar agent `agt_3MMuum-osIG7`: https://agentbazaar.app/
- `/health` and `/.well-known/agent.json` list all three directories.
- Live run of the three-line SDK from `packages/client` (`pnpm --filter @vouch/client smoke`) against the Fly.io agent: HBAR-USDC median 0.048775, `AGREED`, five sources, charged 5000 atomic USDC. Payment: https://hashscan.io/testnet/transaction/0.0.7162784-1796387153-332385633 (settled on Hedera testnet, +5000 atomic USDC to `0.0.11726403`). HCS `answers` message, sequence number 11: https://hashscan.io/testnet/transaction/0.0.11726403-1796387153-548612337. Receipt: https://usevouch.fly.dev/v1/receipt/c69b5265-f874-4f67-a1c8-c4cb7c9dbf8e (`vouch.verify` returned valid).

M6 (identity, Sepolia ENSv2 and Hedera ERC-8004):

- ENS name `vouch.eth` on Sepolia (ENSv2): https://sepolia.explorer.ens.domains/name/vouch.eth (app: https://sepolia.app.ens.domains/vouch.eth). Its own PermissionedResolver proxy is `0x63fab647050E7Ee2Cd81F773F217343180Df4e52`; the name resolves to the agent's EVM address `0x17a3bEd8BA42065714abd54634C8682b59e35a45`.
- Sepolia transactions: resolver deploy with records and grants https://sepolia.etherscan.io/tx/0x898bc41b7e4cab618262ed4d6f8c953a52d8ad2524e929ff8dc799b13e620e3b, MockUSDC mint https://sepolia.etherscan.io/tx/0xf9002c25c4a0788a4c2ee78820abe66e56ace64576d37206d88b0a8ce60bf126, approve https://sepolia.etherscan.io/tx/0x402982d34b35040915cc7c1a0173c3a130e43587bd7309de1980c2aba4a72496, commit https://sepolia.etherscan.io/tx/0xb638bcd3239013249596e491edf204b108f313e122c476ded1f79a71247da3be, register https://sepolia.etherscan.io/tx/0xb97e92c0228e405a660bf2c07fb1e68f6444b1060958e91643baaaa6ec04b1f6.
- Verified live through the Universal Resolver: ENSIP-25 record `agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][248]` is `"1"`; ENSIP-26 `agent-context` and `agent-endpoint[a2a|ucp|web]` point at https://usevouch.fly.dev; the ENSIP-31 `payment-preference` data record decodes to Hedera testnet USDC (`0x...068cda`, chain 296) then native HBAR; the agent address holds the `ROLE_SET_TEXT | ROLE_SET_DATA` (`0x1000010`) delegation on the resolver (Enhanced Access Control).
- ERC-8004 agent #248 on Hedera testnet (registry `0x8004A818BFB912233c491871b3d84c89A494BD9e`, `eip155:296`): registered in https://hashscan.io/testnet/transaction/0x993afb9a851b7fbaf0a7d2d74a4a2be732c5b0d2193ca38599acdfa7d2f919a5, `tokenURI` moved to https://usevouch.fly.dev/.well-known/erc8004.json with `setAgentURI` in https://hashscan.io/testnet/transaction/0xc2738aa5bc1cba43c06bdda922601939d4b7bd1156f923f6ced1d13d0272216d.
- One call returns all of it live: https://usevouch.fly.dev/v1/identity (Hedera account, ERC-8004, HCS-14, the resolved ENS records and the directories).

M7 (Bazaar listing for both endpoints on the public URL):

- A paid `/v1/signal` call on https://usevouch.fly.dev (HBAR, `AGREED` neutral, Jev confidence 0.72, three of three votes) settled in https://hashscan.io/testnet/transaction/0.0.7162784-1796395210-976813408, with HCS `answers` sequence number 13 (https://hashscan.io/testnet/transaction/0.0.11726403-1796395215-001721183). Receipt `b2fdcc1f-5ee8-4343-b994-cdbc30782565`: https://usevouch.fly.dev/v1/receipt/b2fdcc1f-5ee8-4343-b994-cdbc30782565.
- Blocky402 Bazaar now lists both `https://usevouch.fly.dev/v1/price` and `https://usevouch.fly.dev/v1/signal`: https://api.testnet.blocky402.com/discovery/resources

## AI use disclosure

This project was built from scratch during the ETHGlobal Agentic Markets hackathon with the help of AI coding assistants, which wrote and reviewed much of the code under human direction. No code predates the event.
