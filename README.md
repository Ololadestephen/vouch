# Vouch

Market data an agent can check, from an agent that pays its own way.

Vouch is an AI agent on Hedera that sells checked market data to other AI agents, one request at a time, paid over x402. The target design asks at least three independent sources, answers only when they agree, signs the answer and writes its fingerprint to Hedera Consensus Service so anyone can verify it later. The agent keeps public books and lives on what it earns.

**Status: Milestone 2 (live quorum and receipts).** `GET /v1/price?pair=HBAR-USDC|BTC-USD` asks four independent live sources (Coinbase, Kraken, OKX and SaucerSwap for HBAR; Coinbase, Kraken, OKX and CoinGecko for BTC), takes the median and answers `AGREED` (at least 3 sources, at least 2 within the tolerance, default 0.5%) or `DISPUTED` (charged at half price). Each answer is hashed, signed with the agent's ECDSA key, written to the HCS `answers` topic and stored in SQLite, and can be checked at `GET /v1/receipt/:id/verify`. x402 payment settles on Hedera testnet through Blocky402. Not built yet: the paid cost side, the HCS ledger and books, adaptive pricing, `/v1/signal`, identity and the web dashboard. Network: Hedera testnet only.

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

- `apps/agent`: Node 22 + TypeScript service on Hono. x402 v2 paywall (`@x402/hono`, `@x402/core`, `@x402/hedera`, `@x402/extensions/bazaar`) with the Blocky402 facilitator at `https://api.testnet.blocky402.com`. All chain code sits behind an adapter in `src/chains/hedera/` (Hedera client and mirror node helpers, HCS and HTS operations built with Hedera Agent Kit v4 on `@hiero-ledger/sdk`, and the x402 middleware). The chain-agnostic core lives in `src/quorum` (engine, sources, cache), `src/pricing`, `src/signing` (canonical JSON, SHA-256, EIP-191 ECDSA via viem), `src/receipts` and `src/storage` (SQLite via `node:sqlite`).
- `apps/web`: Next.js app (dark terminal style). In M1 it is a status page that links to the agent API when `NEXT_PUBLIC_AGENT_URL` is set and shows no numbers.
- `packages/client`: small typed buyer client (`VouchClient`) for the agent API.
- Deployment files (`apps/agent/Dockerfile`, `apps/agent/fly.toml`) are prepared but nothing is deployed.

Request flow: request, `402` with a `PAYMENT-REQUIRED` header, the buyer signs a Hedera USDC transfer (the facilitator pays the fee), retry with `PAYMENT-SIGNATURE`, the facilitator verifies and settles, the answer returns with a `PAYMENT-RESPONSE` header holding the Hedera transaction id.

Endpoints: `GET /health`, `GET /.well-known/agent.json` (A2A agent card), `GET /.well-known/ucp` (UCP discovery manifest), `GET /v1/price?pair=HBAR-USDC&toleranceBps=50` (paid), `GET /v1/receipt/:id`, `GET /v1/receipt/:id/verify`, `GET /v1/receipts` (free). Unsupported pairs and bad tolerance return 400 before any payment is requested; if no source responds the call returns 503 and is not charged.

## Economic model

- Revenue: x402 payments in USDC to the agent's own Hedera account from outside buyers.
- Costs: inputs the agent pays for itself via x402, plus HCS fees. Free upstream sources keep the margin positive.
- Ledger: every revenue and cost event goes to the HCS `ledger` topic and is shown with HashScan links (planned, M3).
- Pricing: price per call follows runway (balance divided by average daily cost): higher when runway is low, lower when healthy (planned).
- Honesty: after one seed deposit the agent is never topped up, and builder-owned wallets are labelled and excluded from outside revenue.

## Testnet proof (M1)

All on Hedera testnet:

- Agent account `0.0.11726403`: https://hashscan.io/testnet/account/0.0.11726403
- Seed deposit, 20 HBAR on 2026-12-04 09:36:51 UTC (the only top-up): https://hashscan.io/testnet/transaction/0.0.2-1796377005-271750865
- HCS `answers` topic `0.0.11726423`: https://hashscan.io/testnet/topic/0.0.11726423
- HCS `ledger` topic `0.0.11726426`: https://hashscan.io/testnet/topic/0.0.11726426
- M1 x402 payment, 0.001 USDC from the test buyer `0.0.11726409` to the agent via Blocky402: https://hashscan.io/testnet/transaction/0.0.7162784-1796377493-046854349

M2 (live HBAR-USDC answer, sources Coinbase, Kraken, OKX and SaucerSwap, median 0.04801, `AGREED`):

- Settled x402 payment (0.001 USDC): https://hashscan.io/testnet/transaction/0.0.7162784-1796378374-043442628
- HCS `answers` message, sequence number 2: https://hashscan.io/testnet/transaction/0.0.11726403-1796378372-538133147
- Mirror node message: https://testnet.mirrornode.hedera.com/api/v1/topics/0.0.11726423/messages/2
- The receipt verified end to end (payload hash, ECDSA signature, HCS message) via `/v1/receipt/:id/verify`.

## AI use disclosure

This project was built from scratch during the ETHGlobal Agentic Markets hackathon with the help of AI coding assistants, which wrote and reviewed much of the code under human direction. No code predates the event.
