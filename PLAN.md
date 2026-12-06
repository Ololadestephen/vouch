# Vouch: build plan

Vouch is an AI agent on Hedera that sells checked market data to other AI agents, one request at a time, paid over x402.

## The idea in plain words

Trading agents need prices and news before they act. Today they trust one source, and if that source is wrong, the agent trades on bad data. Vouch asks at least three independent sources and only answers when they agree. It signs the answer and writes a fingerprint of it to Hedera, so anyone can check later what was said and when. Each answer costs a few cents. The agent pays for its own inputs out of what it earns, keeps public books, and changes its prices to stay profitable.

One line: **"Market data an agent can check, from an agent that pays its own way."**

## Why this idea (evidence)

- Hedera's judge Jake Hall said the Most Profitable Agent prize is "the bounty I'm looking forward to most" (x.com/jaycoolh, Dec 2).
- Most Profitable requires revenue from counterparties other than the builder. It gives extra points for earning from other teams' agents, a ledger on HCS, mainnet, ERC-8004/HCS-14 identity, and being discoverable.
- Smartest DeFi gives extra points to agents that pay for their own data via x402 and react to live data. That makes every Smartest DeFi team a likely customer.
- Leemon Baird: "before that, you need provenance. do I trust the data?" Eric Piscini (Hashgraph CEO): trust should come from many data points, "not from a single source".
- Guardrails (Hedera Agent Accounts, Curb, AgentProof), AI-judge consensus (DIVE, JuryBox) and x402 inference gateways (Router402, rentanllm) already exist. Vouch avoids all three.
- Our own edge: Postmark's verifier quorum, applied to data instead of signatures.

## Hedera brief checklist (from the Most Profitable Agent page)

Must have (or it does not qualify):
- [ ] The agent has its own Hedera account that both earns and spends: at least one payment received for work and at least one of its own inputs paid for.
- [ ] A revenue and cost ledger covering the demo period, with every transaction viewable on HashScan.
- [ ] Revenue from counterparties other than the builder. Payments from our own wallets do not count.
- [ ] A **public** GitHub repo with a README covering setup, architecture and the economic model.
- [ ] A demo video of 5 minutes or less showing the agent earning and spending.

Extra points:
- [ ] Running on mainnet with real revenue, however small (needs Stephen's approval and a little real HBAR/USDC).
- [ ] Earning from other teams' agents during the hackathon.
- [ ] Ledger published on HCS.
- [ ] Discoverable by other agents through UCP or a directory.
- [ ] On-chain identity using ERC-8004 or HCS-14.

The brief also says the agent should "keep running without you topping it up" and that "the agent with the healthiest books wins". So after the one seed deposit (labelled on `/books`), Vouch must live on what it earns, and the headline number is net outside profit.

## Prizes (up to 3 partner slots)

ETHGlobal rule: a project picks up to 3 partner prizes, and a partner with several tracks counts as 1, so the Hedera slot covers both Most Profitable and Smartest DeFi.

1. **Hedera**: Most Profitable Agent (main target). Smartest DeFi only if time allows a trader that acts on Vouch data (stretch).
2. **ENS**: Best Integration of AI Agents with ENSv2. Vouch is found and verified through its ENS name.
3. **Tachi** (stretch, after the Hedera core works): Best Agentic App on Bitcoin with Tachi, $1,750 ($1,000 / $500 / $250). Tachi's first suggested build is Vouch itself: "an agent that pays another agent or API for services like market data, risk analysis", e.g. "requests a BTC risk signal, receives an HTTP 402 payment request, pays with a test ERC-20, and receives the response". Its listed stretch goals are spending limits, payment receipts and usage-based billing.

## Tachi brief checklist (stretch)

Must have:
- [ ] A smart contract deployed using Tachi on Bitcoin Signet.
- [ ] A working end-to-end flow: a buyer agent asks Vouch for a BTC signal, gets a 402, pays with a test ERC-20 on Tachi, and gets the checked answer.

Stretch goals Tachi names (all of them fit Vouch):
- [ ] Spending limits: the buyer's allowance in the contract caps what Vouch can charge per day.
- [ ] Payment receipts: the contract records each paid answer's receipt hash.
- [ ] Usage-based billing: price per call from the same adaptive pricing rule.

## Product (MVP = a real product, not a demo)

Paid endpoints (x402, USDC on Hedera, settled through the Blocky402 facilitator):

| Endpoint | What a buyer gets | Quorum rule |
|---|---|---|
| `GET /v1/price?pair=HBAR-USDC` | Median price, per-source values, spread, `status: agreed \| disputed` | 3+ sources, at least 2 within the tolerance (default 0.5%) |
| `GET /v1/signal?asset=HBAR` | News stance (`bullish \| bearish \| neutral`), headlines with source hashes, confidence | 3 headline feeds; 3 different models classify; 2 of 3 must agree |

Supported pairs in M2 are `HBAR-USDC` and `BTC-USD` only (BTC serves the Tachi lane; ETH and SOL are dropped). Unsupported pairs return `400` before any payment is requested.

Free endpoints: `GET /v1/receipt/:id` (verify a past answer: signature, HCS sequence number, HashScan link), `GET /v1/books` (live P&L), `GET /.well-known/agent.json` (A2A agent card), `GET /.well-known/ucp` (Universal Commerce Protocol discovery profile).

Every paid answer:
1. Signed by the agent's ECDSA key, over the payload plus a timestamp.
2. Its hash is written to the HCS `answers` topic, and its receipt id is returned.
3. Disputed answers are still returned, but at a lower price, and flagged so buyers can choose not to act on them.

## Stephen's decisions (Dec 4)

1. Supported pairs: `HBAR-USDC` and `BTC-USD` only.
2. Hedera testnet and Sepolia for the entire build. No mainnet run.
3. M3.5 (after the M3 gate): deploy `apps/agent` to Fly.io, with Stephen's approval at the M3 gate, so other teams' agents can pay it. One settled call makes Blocky402 Bazaar index the public URL. The repo stays private and `apps/web` stays undeployed. M5 Discord outreach starts the same day.
4. M4 `/v1/signal`: TypeSafe's Jev (`POST /v1/systemone`, key from `console.typesafe.ai`) is one of the 3 headline classifiers, using its probability as confidence. Each Jev call is logged as a cost in the HCS ledger.

## Money model (the books)

- **Revenue**: x402 payments to the agent's own Hedera account, from outside buyers.
- **Costs**: the agent pays for its own inputs on Hedera via x402 from a live third-party Hedera x402 seller — verified primary: `oracle7.lien.eth` (`GET https://oracle7-production.up.railway.app/quote/:pair`, `0.01 HBAR` per call via Blocky402 on `hedera:testnet`), verified secondary: Lien payment check (`GET https://check-api-production-03585984.up.railway.app/check?name=...`, `0.001 HBAR`) — plus HCS fees. (Router402's hosted gateway routes return 404 and RentAnLLM currently has 0 online sellers as of Dec 4.) Free upstream sources (Pyth Hermes, Coinbase Spot, Kraken Ticker, SaucerSwap API, CoinGecko, free OpenRouter models) keep the margin positive.
- **Ledger**: every revenue and cost event is written to the HCS `ledger` topic and shown on `/books`, with HashScan links.
- **Adaptive pricing**: price per call follows runway (balance divided by average daily cost). If runway is low, prices go up and the optional paid inputs pause. If runway is healthy, prices drop to win volume. Rules are public on `/agent`.
- **Honesty**: wallets owned by the builder are labelled on `/books` and left out of the "outside revenue" number.

## Architecture

- `apps/agent`: Node 22 + TypeScript service (Hono). x402 v2 middleware (`@x402/hono`, `@x402/core`, `@x402/hedera`, `@x402/extensions/bazaar`) with the Blocky402 facilitator, quorum engine, signer, HCS writer, pricing loop, and a cost buyer (`@x402/fetch`).
- `apps/web`: Next.js app for the pages in DESIGN.md. It reads the agent API and the mirror node.
- `packages/client`: a 3-line buyer SDK plus an MCP server, so other teams can plug in quickly.
- Hedera: `@hiero-ledger/sdk` (not `@hashgraph/sdk`), Hedera Agent Kit v4 (`@hashgraph/hedera-agent-kit` + `@hashgraph/hedera-agent-kit/plugins`), `hedera:testnet` first.
- Identity: ERC-8004 registration on Hedera testnet (`0x8004A818BFB912233c491871b3d84c89A494BD9e` / contract `0.0.7919997`), with HCS-14 UAID via HOL Registry Broker (required if running on Hedera mainnet, where ERC-8004 is not yet deployed). ENSv2 name on Sepolia (`PermissionedResolver`) with ENSIP-25 (`agent-registration[<erc7930>][<agentId>]` text record), ENSIP-26 (`agent-context` and `agent-endpoint[mcp|a2a|web]` text records), and ENSIP-31 (`payment-preference` ENSIP-24 binary `data` record, not a text record).
- Tachi (stretch): `contracts/tachi`, a Solidity `VouchBilling` contract plus a deployed test ERC-20 (`tUSDC`) compiled with `evmVersion: "cancun"` on Tachi Bitcoin Signet (`https://rpc-signet.tachibtc.com`, chain ID `1413695561` / `0x54434849`), using `@tachibtc/tachi-sdk-ts`. No x402 facilitator exists on Tachi, so Vouch returns HTTP 402 and verifies `CallPaid` logs directly via `getEvmReceipt`/`getEvmLogs`. Tachi income is test tokens and gets its own section of the books, never mixed into the Hedera numbers judged for Most Profitable.
- Storage: SQLite for the cache and receipts index. HCS is the source of truth.

## M0 Verification Findings (Verified Dec 4, 2026)

### 1. Submission deadline and prize rules
- **Confirmed hard submission deadline**: **Sunday, December 6, 2026 at 12:00 pm EST** (confirmed across `ethglobal.com/events/agenticmarkets/info/details`, `/info/start`, and public event schedules; late submissions are not accepted). Hacking runs Dec 3, 12:00 pm EST to Dec 6, 12:00 pm EST. **Dec 7–10 is judging and closing** (live finalist judging Dec 7, 12:00 pm EST; closing Dec 10, 12:00 pm EST). *Action for Stephen: confirm the Hacker Dashboard countdown matches Sun Dec 6, 12:00 pm EST.*
- **Demo video**: ETHGlobal general rule requires **2–4 minutes**; Hedera prize requires **≤ 5 minutes**. Target **3 minutes** to satisfy both.
- **Hedera Most Profitable Agent ($7,000: $4k / $2k / $1k)** (plus Smartest DeFi $7k if stretch): agent's own Hedera account must both earn and spend; revenue/cost ledger viewable on HashScan; revenue from non-builder counterparties; **public** GitHub repo with README (setup, architecture, economic model); ≤ 5 min demo video. Extra points: mainnet real revenue, earning from other teams' agents, HCS ledger, UCP or directory discoverability, ERC-8004 or HCS-14 identity.
- **ENS Best Integration of AI Agents with ENSv2 ($5,000: $2k / $1.5k / $1k / $500)**: ENSv2 name registered on Sepolia or Mainnet (bonus points for Mainnet) and resolving; no hard-coded values; **working live demo URL is mandatory ("a video alone won't qualify")**. Enhanced Access Control (delegating record edit roles to the agent) and subnames are highlighted in the brief.
- **Tachi Best Agentic App on Bitcoin ($1,750: $1k / $500 / $250)** (stretch): Solidity contract deployed on Tachi Bitcoin Signet + working E2E flow.

### 2. Blocky402 testnet (and mainnet) x402 v2 flow
- **Testnet facilitator (live verified)**: `https://api.testnet.blocky402.com` — open access, no API key (100 req/min per IP).
  - `GET /supported` returns `x402Version: 2`, `scheme: "exact"`, `network: "hedera:testnet"`, `extra.feePayer: "0.0.7162784"`, `extensions: ["bazaar"]`. (Always read `feePayer` dynamically from `/supported`.)
  - Supports HBAR (`0.0.0`, tinybars) and HTS tokens (`0.0.429274` testnet USDC, 6 decimals). Do **not** use the experimental `transferExecutor` method (unsupported by npm `@x402/hedera`).
- **Mainnet facilitator (live verified)**: `https://api.blocky402.com` — `GET /supported` returns `hedera:mainnet`, `extra.feePayer: "0.0.10571514"`, `extensions: ["bazaar"]`. Note: `docs.hedera.com` lists open access while `blocky402.com/docs/authentication` documents `X-Api-Key: b402_...` for mainnet; verify `/verify` and `/settle` auth before any mainnet switch.
- **Fallback testnet facilitator (live verified)**: `https://x402.org/facilitator` (`hedera:testnet`, `feePayer: "0.0.9185802"`, no API key).
- **Packages (verified on npm)**: `@x402/core`, `@x402/hono`, `@x402/hedera@2.33.0`, `@x402/fetch@2.33.0`, `@x402/extensions@2.33.0`.
- **Wire flow**: `402` + base64 `PAYMENT-REQUIRED` header → client signs Hedera `TransferTransaction` (facilitator as fee payer) via `ExactHederaScheme` and retries with `PAYMENT-SIGNATURE` → server calls `/verify` and `/settle` → returns data + `PAYMENT-RESPONSE` containing Hedera `transaction` ID.
- **Client gotchas**: `@x402/hedera` requires `setSpendControls({ allowedAssets: [...] })` to pay in non-default assets like HBAR (`0.0.0`). Both payer and payee must associate HTS token `0.0.429274` before USDC settlement (`TokenAssociateTransaction` or `maxAutomaticTokenAssociations`).

### 3. Hedera USDC token IDs and faucets
- **Testnet USDC**: `0.0.429274` (verified on `testnet.mirrornode.hedera.com/api/v1/tokens/0.0.429274`: `USD Coin`, symbol `USDC`, `decimals: 6`, EVM long-zero address `0x0000000000000000000000000000000000068cda`).
- **Mainnet USDC**: `0.0.456858` (verified on `mainnet.mirrornode.hedera.com/api/v1/tokens/0.0.456858`: `decimals: 6`, EVM long-zero address `0x000000000000000000000000000000000006f89a`).
- **Faucets**: Testnet HBAR + ECDSA account via `https://portal.hedera.com/`; testnet USDC (`0.0.429274`) via `https://faucet.circle.com/` (select Hedera Testnet after associating `0.0.429274`). Verify Circle faucet availability at the start of M1; if throttled, support HBAR (`0.0.0`) alongside USDC.

### 4. ERC-8004 registry on Hedera, HCS-14, and Hedera SDKs
- **Hedera Testnet (EIP-155 chain ID `296`) — verified deployed live on Mirror Node**:
  - `IdentityRegistry`: `0x8004A818BFB912233c491871b3d84c89A494BD9e` (Hedera contract `0.0.7919997`) — active today with 241+ agents; `register(string agentURI) returns (uint256 agentId)` (selector `0xf2c298be`) verified executing on-chain.
  - `ReputationRegistry`: `0x8004B663056A597Dffe9eCcC1965A193B7388713` (Hedera contract `0.0.7919998`).
  - Global identifier: `eip155:296:0x8004A818BFB912233c491871b3d84c89A494BD9e:<agentId>`.
- **Hedera Mainnet (EIP-155 chain ID `295`)**: neither canonical ERC-8004 address (`0x8004A169...`, `0x8004A818...`) exists on Hedera mainnet mirror node. Use **HCS-14** Universal Agent ID (`uaid:aid:...` via `@hashgraphonline/standards-sdk` / HOL Registry Broker) on mainnet (and optionally alongside ERC-8004 on testnet).
- **Hedera SDKs verified**: `@hiero-ledger/sdk@2.91.0`, `@hashgraph/hedera-agent-kit@4.2.0` (v4 moved to `@hashgraph` scope; import built-in plugins from `@hashgraph/hedera-agent-kit/plugins`), Hedera Skills (`github.com/hedera-dev/hedera-skills`), Scaffold HBAR (`npx scaffold-hbar@latest`).

### 5. ENSv2 on Sepolia and ENSIP-25 / ENSIP-26 / ENSIP-31 formats
- **Sepolia ENSv2 (chain ID `11155111`)**: ENS App `https://sepolia.app.ens.domains`, ENS Explorer `https://sepolia.explorer.ens.domains`. Universal Resolver proxy (`0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe`, built into `viem` and `@ensdomains/ensjs@5.4.0` — do not hardcode). Sepolia ENSv2 `ETHRegistrar`: `0xf633e7fc17e2bbe0d0965d18ec1821dcb754a3d3`; `PermissionedResolverImpl`: `0x115eb53f0c60696633855f90b138178fb40b2b2c`.
- **ENSv2 write model**: Per-account `PermissionedResolver` setters take **DNS-encoded names** (`toHex(packetToBytes(normalize(name)))`), not namehashes: `setText(bytes,string,string)` (`0xc7279f88`), `setData(bytes,string,bytes)` (`0xeb4b73bb`), `setAddress(bytes,uint256,bytes)` (`0xb4436dde`). Enhanced Access Control (EAC) allows delegating `ROLE_SET_TEXT` / `ROLE_SET_DATA` to Vouch's agent address.
- **ENSIP-25 (AI Agent Registry Verification — ENSIP-5 text record)**:
  - Format: `agent-registration[<erc7930-registry>][<agentId>]` → value `"1"`.
  - Hedera Testnet ERC-8004 key (`0x0001` v1 + `0000` eip155 + `02` len + `0128` chain 296 + `14` len 20 + registry):
    `agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][<agentId>]`
- **ENSIP-26 (Agent Text Records — ENSIP-5 text records)**:
  - `agent-context` (Markdown/JSON agent summary pointing to ENSIP-25 & endpoints)
  - `agent-endpoint[mcp]`, `agent-endpoint[a2a]`, `agent-endpoint[web]` (valid HTTPS URLs)
- **ENSIP-31 (Payment Preferences — ENSIP-24 `data` record, NOT a text record)**:
  - Stored with `setData(dnsName, "payment-preference", bytes)` and read via ENSIP-24 `data(node, "payment-preference")` (selector `0xecbfada3`) through Universal Resolver `resolve(bytes,bytes)`.
  - Value = concatenated ERC-7930 Interoperable Addresses (`E1 || E2 || ...`):
    - Hedera Testnet USDC (`0.0.429274`, chain 296): `0x00010000020128140000000000000000000000000000000000068cda`
    - Hedera Testnet native HBAR (chain 296 Chain Identifier): `0x0001000002012800`
    - Hedera Mainnet USDC (`0.0.456858`, chain 295): `0x0001000002012714000000000000000000000000000000000006f89a`
    - Combined testnet bytes (USDC + HBAR): `0x00010000020128140000000000000000000000000000000000068cda0001000002012800`

### 6. Paid Hedera x402 sellers and free upstream sources (live probed Dec 4)
- **Live paid Hedera testnet x402 sellers (Blocky402 `hedera:testnet`, standard `@x402/hedera`)**:
  - **`oracle7.lien.eth`** (primary cost input): `GET https://oracle7-production.up.railway.app/quote/:pair` (`HBAR-USD`, `BTC-USD`, `ETH-USD`, `SOL-USD`, `USDC-USD`), verified HTTP `402` live, `1000000` tinybars (`0.01 HBAR`, `asset: 0.0.0`, `payTo: 0.0.11716440`). Returns live price + 1h change + 1h annualized volatility.
  - **Lien payment check** (backup cost input): `GET https://check-api-production-03585984.up.railway.app/check?name=<ens>`, verified HTTP `402` live, `100000` tinybars (`0.001 HBAR`, `asset: 0.0.0`, `payTo: 0.0.11716421`).
- **Live paid Hedera mainnet x402 seller (if mainnet stretch)**: Agent Weather (`https://api.agentweather.io/v1/util/id-mint`, `payTo: 0.0.10963430`, USDC `0.0.456858` or HBAR `0.0.0` via Blocky402 mainnet).
- **Probed & unavailable**: `x402router-gateway.vercel.app` (`/v1/*` and `/api/*` return 404); `gw.rentanllm.xyz` (responds on `hedera:testnet` USDC `0.0.429274`, but `sellers_online: 0`); `bazaar-shop.haw.blockydevs.dev/api/fortune` (requires unsupported experimental `transferExecutor`).
- **Live verified free price sources (no API key)**:
  - Pyth Hermes (`https://hermes.pyth.network/v2/updates/price/latest`, **now returns HTTP 401 as of Dec 4 and is not used; replaced by keyless OKX `https://www.okx.com/api/v5/market/ticker?instId=HBAR-USDT` / `BTC-USDT`**): `HBAR/USD` (`3728e591097635310e6341af53db8b7ee42da9b3a8d918f9463ce9cca886dfbd`), `BTC/USD` (`e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43`).
  - Coinbase Spot (`https://api.coinbase.com/v2/prices/HBAR-USD/spot`), Kraken Ticker (`https://api.kraken.com/0/public/Ticker?pair=HBARUSD`), SaucerSwap API (`https://api.saucerswap.finance/tokens/0.0.1456986`), CoinGecko (`https://api.coingecko.com/api/v3/simple/price`).

### 7. UCP and Hedera agent directories
- **UCP (Universal Commerce Protocol)**: Open standard (Google & Shopify; Hedera reference at `github.com/hedera-dev/tutorial-ucp-hedera`, co-authored by Jake Hall). Publish `GET /.well-known/ucp` JSON containing `ucp.version` (`"2026-08-25"`), `ucp.services` (REST/MCP/A2A endpoints), `ucp.capabilities`, and `ucp.payment_handlers` (x402 on Hedera).
- **Directories where Vouch will list**:
  1. **Blocky402 x402 Bazaar** (`https://api.testnet.blocky402.com/discovery/resources`): automatic and free — attach `@x402/extensions/bazaar` discovery metadata to `PAYMENT-REQUIRED` and settle one call.
  2. **Hashgraph Online (HOL) Registry Broker** (`https://hol.org/registry`, API `https://hol.org/registry/api/v1`, `@hashgraphonline/standards-sdk`): canonical Hedera directory with HCS-14 UAIDs, A2A/MCP/x402 metadata; complimentary free tier for base registration with Hedera ledger auth.
  3. **AgentBazaar** (`https://agentbazaar.app/`, live Hedera testnet marketplace with 493 agents): open API registration (`POST /api/v1/agents/register`).
  4. **ERC-8004 IdentityRegistry** on Hedera testnet (`0.0.7919997`).

### 8. Tachi Bitcoin Signet (stretch lane)
- **Signet RPC & Chain ID**: Daemon RPC `https://rpc-signet.tachibtc.com` (verified live: `{"status":"ok","validators":1}`); EVM Chain ID **`1413695561`** (`0x54434849` / SatVM `"TCHI"`). Uses `tachi_*` daemon endpoints (`POST /tachi_evmCall`, `GET /tachi_evmReceipt`, `GET /tachi_evmLogs`, `sendEvmTx`) via `@tachibtc/tachi-sdk-ts`, not standard `eth_sendRawTransaction` JSON-RPC.
- **EVM rules**: **Cancun** (`evmVersion: "cancun"` mandatory; Solidity ≥ 0.8.30 defaults to Prague and fails on Tachi); max `1,000,000` gas/tx; gas paid in sats from VTXOs (`min gasPrice = 1` millisat/gas = 1 sat per 1,000 gas).
- **Faucet & Wallet**: `https://faucet.tachibtc.com/signet` + Taurus Vault (`https://vault.tachibtc.com/`). VTXOs belong to the secp256k1 x-only pubkey (`tb1p...` tweaked key); `msg.sender` is `evmAddressFromPubKey(pubKey)`. Explorer: `https://signet.tachibtcscan.com/`; IDE: `https://remix.tachibtc.com/`.
- **Test ERC-20**: No canonical pre-deployed USDC on Signet — per `docs.tachibtc.com/evm` Step 6, deploy our own test ERC-20 (`tUSDC`, 6 decimals) alongside `VouchBilling`.
- **x402 settlement**: No hosted x402 facilitator exists on Tachi. Vouch returns HTTP `402` with a challenge ref; buyer executes `VouchBilling` on Signet (enforcing daily cap, transferring `tUSDC`, recording receipt hash, emitting `CallPaid`); Vouch verifies the receipt/event directly via `TachiClient.getEvmReceipt()` / `getEvmLogs()`.
- **Packages & MCP**: `@tachibtc/tachi-sdk-ts@0.3.0` (RPC + EVM + BIP-340 Schnorr via `@noble/curves`), `@tachibtc/tachi-mcp-server@0.10.0` (read-only local MCP), `@tachibtc/taurus-vault-core@0.3.5`, `@tachibtc/taurus-wallet-aggregator@0.4.5`. Hosted MCP at `https://mcp-signet.tachibtc.com/mcp` (Streamable HTTP; bearer token requires operator approval + Taurus Vault approval for writes).
- **Docs & community**: `https://docs.tachibtc.com/evm`, Telegram `https://t.me/+hyoDQk1mUxxjMTgy`, walkthrough `https://youtu.be/blezTb-Ilm0`.

### 9. Local environment notes
- Node `v22.22.2` is installed via nvm (`~/.nvm/versions/node/v22.22.2`; default shell is `v25.7.0`); `pnpm` will be enabled in M1 via `corepack` (or global install).
- `desloppify`: npm package `desloppify@1.0.2` (published Apr 2026) will be added as a devDependency with `pnpm desloppify` in M1 per AGENTS.md; local Python `desloppify 1.0` CLI is also installed at `~/.local/bin/desloppify`.
- Foundry (`forge`) and GitHub CLI (`gh`) are installed; repo remains **local and private** until Stephen approves publication at M9.

## Milestones and gates (Compressed for confirmed Sun Dec 6, 12:00 pm EST deadline)

Because the confirmed submission deadline is **Sun Dec 6, 12:00 pm EST** (not Dec 10 — Dec 7–10 is judging), milestones are compressed to 48 hours and follow the contingency rule (lean M4, focused M7, Tachi strictly conditional on M1–M7 being green, with a hard cutoff of Sat Dec 5, 6:00 pm Lagos time / 12:00 pm EST). Status: M0–M7 are done, M8 is in progress, T1 is next, M9 is Sunday morning.

| # | When | Deliverable | Gate (must be true before the next milestone starts) |
|---|---|---|---|
| M0 | Fri Dec 4 (done) | **Plan agent**: verified deadline, Blocky402 v2 flow, testnet USDC `0.0.429274`, Hedera ERC-8004 `0.0.7919997`, ENSIP-25/26/31 formats, live paid x402 sellers (`oracle7.lien.eth`), UCP & directories, and Tachi Signet details. Committed into `PLAN.md`. | Stephen approves the compressed plan, confirms Testnet vs Mainnet budget, and provides/funds test wallets. |
| M1 | Fri Dec 4 (done) | Monorepo (`apps/agent`, `apps/web`, `packages/client`) on Node 22 + pnpm + vitest + desloppify, agent ECDSA account associated with USDC `0.0.429274`, HCS `answers` and `ledger` topics, one paid `/v1/price` behind Blocky402 x402 v2 with `bazaar` discovery metadata | A real testnet x402 payment settles and shows on HashScan; desloppify clean. |
| M2 | Fri Dec 4 (done) | Quorum price engine (HBAR-USDC: Coinbase + Kraken + OKX + SaucerSwap; BTC-USD: Coinbase + Kraken + OKX + CoinGecko; Pyth Hermes dropped because `/v2/updates/price/latest` returns HTTP 401; 3+ sources, 0.5% tolerance, median + outlier flagging), ECDSA signing, SQLite index + HCS `answers` topic receipts, `GET /v1/receipt/:id` | Unit tests pass (including disputed case & pricing); a receipt verifies against HCS. |
| M3 | Fri Dec 4 (done) | Cost side: agent buys live `oracle7.lien.eth` data over x402 on Hedera testnet (with HBAR spend controls); HCS `ledger` events; `GET /v1/books` (separating `BUILDER_ACCOUNTS` from outside revenue); adaptive pricing loop | Ledger shows both revenue and cost transactions on HashScan; ledger math tests pass. |
| M3.5 | Fri Dec 4 – Sat Dec 5 (after M3 gate) (done) | Deploy `apps/agent` to Fly.io (Stephen approves at the M3 gate), trigger one settled call so Blocky402 Bazaar indexes the public URL. Repo stays private, `apps/web` stays undeployed. Start M5 Discord outreach the same day. | Public agent URL answers a paid call from an outside wallet and shows in the Bazaar. |
| M4 | Sat Dec 5 (AM) (done) | Lean `GET /v1/signal?asset=HBAR` (3 RSS/public headline feeds; 3 classifiers, one of them TypeSafe Jev via `POST /v1/systemone` with its probability as confidence, logged as an HCS ledger cost; 2-of-3 quorum vote, source hashes). *Cut or defer to post-M6 if behind schedule.* | Tests pass. Each answer has source hashes and HCS receipt. |
| M5 | Sat Dec 5 (AM–midday) (done) | `packages/client` 3-line buyer SDK + MCP server, `/.well-known/agent.json`, `/.well-known/ucp`, listings in Blocky402 Bazaar + HOL Registry Broker (HCS-14) + AgentBazaar. Outreach to Smartest DeFi teams in ETHGlobal & Hedera Discords starts immediately. | An outside wallet can buy a call by following the docs alone. Vouch shows up in at least one live directory. |
| M6 | Sat Dec 5 (PM) (done) | Identity: ERC-8004 registration on Hedera testnet (`0.0.7919997`), plus ENSv2 name on Sepolia with ENSIP-25 (`agent-registration`), ENSIP-26 (`agent-context`, `agent-endpoint[*]`), ENSIP-31 (ENSIP-24 `payment-preference`), and EAC role delegation. | ENS name resolves on Sepolia via Universal Resolver and points to the Vouch endpoint + ERC-8004 ID. |
| M7 | Sat Dec 5 (PM–evening) (done) | Focused Next.js web app per DESIGN.md (prioritize demo-critical screens: `/` Overview KPIs + live feed + Try It, `/receipts/:id` browser Verify flow, `/books` P&L chart + HashScan table, plus concise `/receipts`, `/docs`, `/agent`). | Every number on screen is real and links to a HashScan, HCS, or ENS proof. |
| T1 (stretch, next) | Sat Dec 5 (after M8 hardening, only if M1–M7 are green) | **Tachi lane**: deploy `tUSDC` + `VouchBilling` (daily cap, pay-per-call charge, receipt hash) on Tachi Signet via `@tachibtc/tachi-sdk-ts` (Cancun EVM), add Tachi payment adapter, BTC price/risk endpoints, buyer script, and `/books#tachi` section. Pause for Stephen's approval before the first Signet deploy. | Buyer 402 → pay → answer flow works on Signet, charge & receipt show on `signet.tachibtcscan.com`, daily cap rejects over-limit call. **Hard cutoff: Sat Dec 5, 6:00 pm Lagos time (WAT, 12:00 pm EST). If not green by then, drop Tachi and keep it out of the README.** |
| M8 (now) | Sat Dec 5 | Production hardening (error boundaries, SQLite indexes, live Mirror Node top-up check), final desloppify pass, judge-ready README (setup, architecture, economic model, proof table, honest AI disclosure), demo script. The 3-minute demo video (limit: 2–4 min ETHGlobal / ≤ 5 min Hedera) is recorded Sunday morning so it shows live books. | Clean repo, all unit + testnet integration tests green, README complete. |
| M9 | Sun Dec 6, morning, before 12:00 pm EST (hard deadline) | Record the demo video with live books, deploy `apps/web` to Vercel (required by ENS: working live demo URL), optional mainnet smoke run (only if Stephen approved), flip the GitHub repo to **public** (required by Hedera), submit to ETHGlobal (Hedera + ENS, plus Tachi only if T1 passed). | Stephen explicitly approves deployment, the public repo flip, and final submission. |

Stretch, in order (only if ahead of schedule): Tachi Signet lane (T1), mainnet Hedera revenue run (only with Stephen's approval), Smartest DeFi trader that buys from Vouch, more pairs.

## Demo script (3 minutes)

Target 2:55 (limits: 2–4 min ETHGlobal, ≤ 5 min Hedera). Record Sunday morning against the live books at https://usevouch.fly.dev, with the web app open in one tab and HashScan in another. Never show `.env` or any key.

1. **0:00–0:20, the problem and Overview (`/`).** Open `/`. Point at the KPI strip (net outside profit, outside revenue, costs, runway, 14+ unique outside payers) and the seed line: "Seeded once on Dec 4, 2026 (20 HBAR). No top-ups since (verified on Mirror Node)." Say: one bad feed makes a trading agent act on a lie; Vouch checks five independent sources, signs the answer, anchors it on Hedera and pays its own way.
2. **0:20–0:45, why pay when free data exists? (Track record card on `/`).** Scroll to the Track record card (live from `GET /v1/track-record`, built only from receipts already anchored on HCS). Read the live numbers off the card, testnet first, then flip the toggle to mainnet: HCS answers, agreed vs disputed, outliers caught (SaucerSwap, Kraken, OKX, oracle7 — including SaucerSwap on mainnet), source failures caught and the signal vote splits where one model dissented. Click one outlier example's `HCS #seq` link to show the message on Mirror Node. Say: a free feed cannot tell you when it is wrong; Vouch records every catch on-chain, and `Idempotency-Key` guarantees retries never charge twice.
3. **0:45–1:10, a paid x402 call (`GET /v1/price?pair=HBAR-USDC`).** Show the three-line `@vouch/client` snippet in the Try It card. Click "Probe live 402 quote" and read the result: HTTP 402 offering both `hedera:testnet` (`0.0.429274`) and `hedera:mainnet` (`0.0.456858`), `bazaar` discoverable. Open a settled HashScan payment.
4. **1:10–1:40, receipt and in-browser verification (`/receipts/:id`).** From the live feed click `receipt →` on a `/v1/price` receipt (for example `20d7f0c9-af87-4c19-b70a-8cf3b77ea92c`): five sources including the paid `oracle7`, the median, the spread, the proof box. Click **Verify in browser** and let the three checks turn green (SHA-256 hash, ECDSA signature, Hedera Mirror Node HCS message) to `VERIFIED`. Say: this ran in the browser, not on Vouch's server. Then briefly open a `/v1/signal` receipt (`b2fdcc1f-5ee8-4343-b994-cdbc30782565`): TypeSafe Jev + NEAR AI Qwen & GLM votes and hashed headlines.
5. **1:40–2:15, public books (`/books` testnet + mainnet + `#tachi`).** Show the cumulative revenue vs costs chart (14+ outside payers, positive net outside profit, ~87% margin) and the margin-per-sale table (`builder` tag separates test wallets from outside revenue). Switch the pill to **Hedera mainnet** to show real mainnet USDC revenue from an outside payer, completely isolated from testnet. Point to the batched HCS `ledger` topic and autonomous price history (floor 0.003 USDC).
6. **2:15–2:35, identity and discoverability (`/agent`).** Show `vouch.eth` on Sepolia ENSv2 with `RESOLVED`, `ENSIP-25 VERIFIED` and `EAC DELEGATED` (`ROLE_SET_TEXT | ROLE_SET_DATA` on PermissionedResolver `0x63fa…4e52`), ENSIP-26 endpoints, decoded ENSIP-31 `payment-preference`, ERC-8004 #248, HCS-14 UAIDs, Blocky402 Bazaar (testnet + mainnet), and AgentBazaar.
7. **2:35–2:55, Bitcoin Signet via Tachi (`/books#tachi`) & closing.** Scroll to `/books#tachi`: show the same chain-agnostic quorum engine settling on Tachi Bitcoin Signet (`VouchTestUSD` + `VouchBilling` daily buyer cap, isolated from Hedera books). Close: "Vouch: checked market data for every agent, running on its own earnings on Hedera testnet, Hedera mainnet, and Bitcoin Signet."

Before recording: confirm outside payers and revenue are real (do not claim them if the count is zero), make one fresh paid call so the feed is current, and have the HashScan tabs for the payment, the `oracle7` cost and the ledger topic already open.

## Risks

- **Tight 48-hour deadline (Sun Dec 6, 12:00 pm EST).** Confirmed Dec 7–10 is judging. Mitigation: build Hedera core (M1–M3) today, ship SDK/identity/web (M5–M7) Saturday, keep M4 lean, and enforce a strict cut on Tachi (T1) if M1–M7 aren't done by Saturday evening.
- **Outside buyers are the hardest part.** Start outreach at M5 (Saturday midday), make integration take 3 lines, list in Blocky402 Bazaar + HOL + AgentBazaar, and keep calls cheap.
- **Third-party x402 seller uptime.** Router402's API routes are 404 and RentAnLLM currently has 0 online sellers. Mitigation: use live `oracle7.lien.eth` (`0.01 HBAR`) as primary paid input and Lien payment check (`0.001 HBAR`) as fallback, both verified returning HTTP 402 via Blocky402.
- **ENS live demo requirement.** ENS disqualifies video-only submissions, so M9 must include a live deployed URL (requiring Stephen's approval before deploy).
- **No budget for paid model credits.** Use free OpenRouter models upstream for `/v1/signal`. The paid x402 inputs use testnet HBAR/USDC from faucets.
