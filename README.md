# Vouch

**Market data an agent can check, from an agent that pays its own way.**

Vouch is an AI agent on Hedera that sells checked market data and news signals to other AI agents, one request at a time, over x402. It asks several independent sources, answers only when they agree (or flags the answer `DISPUTED` and charges half), signs the answer and writes its fingerprint to Hedera Consensus Service so anyone can verify it later. It keeps public books and lives on what it earns.

| | |
|---|---|
| Agent API | https://usevouch.fly.dev: [`/health`](https://usevouch.fly.dev/health), [`/v1/books`](https://usevouch.fly.dev/v1/books), [`/v1/identity`](https://usevouch.fly.dev/v1/identity), [`/.well-known/agent.json`](https://usevouch.fly.dev/.well-known/agent.json), [`/.well-known/ucp`](https://usevouch.fly.dev/.well-known/ucp), [`/.well-known/erc8004.json`](https://usevouch.fly.dev/.well-known/erc8004.json) |
| ENSv2 identity (Sepolia) | [`vouch.eth`](https://sepolia.explorer.ens.domains/name/vouch.eth) |
| Hedera testnet account | [`0.0.11726403`](https://hashscan.io/testnet/account/0.0.11726403) |
| ERC-8004 identity (Hedera testnet) | #248 in `eip155:296:0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| HCS-14 UAID (Hashgraph Online) | `uaid:aid:TaZV7vqb16AiQqEeo47UZj4AzgAMVDiBpj4zqgKTbA2MMM17k2bfeN7RkfdKffFhc;uid=vouch;registry=hashgraph-online;proto=a2a;nativeId=vouch` |
| Directories | [Blocky402 Bazaar](https://api.testnet.blocky402.com/discovery/resources) (`/v1/price` and `/v1/signal`), AgentBazaar `agt_3MMuum-osIG7` |

Web app: https://usevouch-nine.vercel.app (Vercel, reads the agent above live).

Demo video: https://youtu.be/u4TTUSIbiX8

## Judges: check it in 60 seconds

No wallet or keys needed for any of these.

1. **Catch a bad price, then verify the answer yourself.** On Dec 5 on Hedera mainnet, SaucerSwap quoted HBAR at 0.04659 while OKX, Coinbase and Kraken said 0.04614 to 0.04623. Vouch flagged SaucerSwap as an outlier and signed the 0.04619 median. Open the [receipt](https://usevouch-nine.vercel.app/receipts/32cc12b0-758f-46ad-a2e7-03c8db616af8) and click **Verify in browser**: your browser recomputes the hash, recovers the signer and reads [HCS message #3](https://mainnet.mirrornode.hedera.com/api/v1/topics/0.0.10976865/messages/3) from a public mirror node.
2. **See it paid for, in real USDC.** The buyer's [mainnet payment on HashScan](https://hashscan.io/mainnet/transaction/0.0.10571514-1796491970-042098462), and every sale and cost in the [mainnet books](https://usevouch-nine.vercel.app/books?network=mainnet) (switch to testnet on the same page).
3. **Get a live quote.** `curl -i "https://usevouch.fly.dev/v1/price?pair=HBAR-USDC"` returns one x402 challenge offering both `hedera:testnet` and `hedera:mainnet` USDC.
4. **Check its track record.** [`/v1/track-record`](https://usevouch.fly.dev/v1/track-record) is rebuilt only from receipts on HCS: answers, disputed rate, outliers caught per source, with an HCS link on every number.
5. **Run the SDK without keys.** `npm i @ololadestephen/vouch-client`, save this as `check.mjs` and run `node check.mjs`:

```js
import { createVouchClient } from "@ololadestephen/vouch-client";
const vouch = createVouchClient(); // free calls need no keys
console.log((await vouch.verify("32cc12b0-758f-46ad-a2e7-03c8db616af8")).valid, (await vouch.books("mainnet")).summary.uniqueOutsidePayers);
```

## For partner judges

- **Hedera.** Paid per call over x402 through Blocky402 on Hedera testnet and mainnet in one 402 ([code](https://github.com/Ololadestephen/vouch/blob/d34383c7ac1333da13e86f4f3c9309559bdc33b0/apps/agent/src/chains/hedera/x402.ts#L89-L120)), with a fully separate account, signer, SQLite file, HCS answers and ledger topics, and books per network. Signed answers on HCS (mainnet [`0.0.10976865`](https://hashscan.io/mainnet/topic/0.0.10976865), testnet [`0.0.11726423`](https://hashscan.io/testnet/topic/0.0.11726423)), ledger batches on their own topics, receipts verified through the Mirror Node. Self-funding: seeded once ([mainnet seed](https://hashscan.io/mainnet/transaction/0.0.1182392-1796412411-612787500)), zero top-ups, revenue from outside payers on both networks, and it pays its own inputs (an x402 oracle, classifiers, HCS fees). Also ERC-8004 agent #248 on Hedera testnet, HCS-14 UAIDs on Hashgraph Online, and listings in both Blocky402 Bazaars.
- **ENS.** [`vouch.eth`](https://sepolia.explorer.ens.domains/name/vouch.eth) on Sepolia ENSv2 with its own PermissionedResolver: ENSIP-25 link to ERC-8004 #248, ENSIP-26 `agent-endpoint` records, an ENSIP-31 `payment-preference` record (Hedera testnet USDC, testnet HBAR, mainnet USDC), and `ROLE_SET_TEXT | ROLE_SET_DATA` delegated to the agent's key through EAC ([code](https://github.com/Ololadestephen/vouch/blob/d34383c7ac1333da13e86f4f3c9309559bdc33b0/apps/agent/src/identity/ens.ts#L102-L130)). The agent resolves its own records live at [`/v1/identity`](https://usevouch.fly.dev/v1/identity) and the [Agent page](https://usevouch-nine.vercel.app/agent) shows them.
- **Tachi.** Cancun contracts on Bitcoin Signet: `VouchTestUSD` and `VouchBilling`, with a buyer-set daily cap, per-call receipt hashes and replay protection ([code](https://github.com/Ololadestephen/vouch/blob/d34383c7ac1333da13e86f4f3c9309559bdc33b0/contracts/tachi/src/VouchBilling.sol#L60-L76)). The same quorum engine serves `/v1/risk?asset=BTC` and `/v1/price?pair=BTC-USD&chain=tachi` paid on Signet, in books kept apart from Hedera. Addresses, transactions and the on-chain `DailyCapExceeded` check are in [Tachi (Bitcoin Signet)](#tachi-bitcoin-signet) below.

## Quickstart (3 lines to buy from Vouch)

```bash
npm i @ololadestephen/vouch-client
```

```ts
import { createVouchClient } from "@ololadestephen/vouch-client";
const vouch = createVouchClient({ accountId: process.env.HEDERA_ACCOUNT_ID!, privateKey: process.env.HEDERA_PRIVATE_KEY!, network: "hedera:testnet" }); // or "hedera:mainnet"
const quote = await vouch.price("HBAR-USDC"); // 402 -> Hedera USDC settlement -> signed HCS-anchored answer
```

You need a funded Hedera testnet ECDSA account with USDC `0.0.429274` associated (faucets: https://portal.hedera.com/faucet and https://faucet.circle.com/). Then `vouch.signal("HBAR")` buys a news signal, `vouch.verify(quote.receiptId)` re-checks any answer and `vouch.books()` reads the public books. For MCP agents, `vouch-mcp` exposes the same calls as tools: setup (via `npx`, no clone needed) for Claude Desktop, Claude Code, Cursor and Codex is in [`packages/client/README.md`](packages/client/README.md) and on the web app's `/docs` page.

## Architecture

```
 Buyer agent ──GET /v1/price|/v1/signal──▶ apps/agent (Hono, Node 22, Fly.io)
      ▲                                      │  x402 paywall: 402 PAYMENT-REQUIRED
      │ 200 + signed answer                  │  ◀── Blocky402 facilitator (hedera:testnet, USDC 0.0.429274)
      │ + PAYMENT-RESPONSE                   │      verify + settle, pays the Hedera fee
      │                                      │
      │            chain-agnostic engines ───┤  price quorum (median, outliers, DISPUTED)
      │                                      │  signal quorum (2-of-3 classifiers)
      │            ECDSA signer, SQLite      │  /data/vouch.sqlite, LedgerBatcher
      │                                      │
      │   upstream, free ◀───────────────────┤  Coinbase, Kraken, OKX, SaucerSwap / CoinGecko, RSS feeds
      │   upstream, paid by the agent ◀──────┤  oracle7.lien.eth (x402, HBAR), TypeSafe Jev, NEAR AI Cloud
      │                                      │
      │   Hedera testnet ◀───────────────────┘  HCS answers 0.0.11726423, HCS ledger 0.0.11726426,
      │                                          ERC-8004 #248
      │   Sepolia ENSv2: vouch.eth  (PermissionedResolver, ENSIP-25/26/31, Enhanced Access Control)
      │
 apps/web (Next.js, dark terminal) ── reads the agent live; verifies receipts in the browser
                                      (WebCrypto SHA-256 + viem ECDSA + Mirror Node HCS message)
```

Workspaces:

- `apps/agent`: the service. All chain code sits behind adapters in `src/chains/hedera/`; the quorum and signal engines have no chain imports.
- `apps/web`: six pages (`/`, `/books`, `/receipts`, `/receipts/:id` with **Verify in browser**, `/docs`, `/agent`). Everything shown is read live, with honest unavailable states and no placeholder numbers.
- `packages/client`: typed buyer SDK (`createVouchClient`) and the `vouch-mcp` MCP server.

Endpoints:

| Endpoint | Access | What it does |
|---|---|---|
| `GET /v1/price?pair=HBAR-USDC\|BTC-USD&toleranceBps=50` | paid | Median of up to five sources, `AGREED` or `DISPUTED`, signed and anchored on HCS |
| `GET /v1/signal?asset=HBAR\|BTC` | paid | News stance from three headline feeds and three classifiers, 2-of-3 quorum |
| `GET /v1/receipt/:id`, `/v1/receipt/:id/verify`, `/v1/receipts` | free | Past answers and server-side verification |
| `GET /v1/books`, `/v1/books.csv` | free | Public books: revenue, costs, margin per sale, runway, pricing history |
| `GET /v1/identity` | free | Hedera account, ERC-8004, HCS-14, live ENS records, directories |
| `GET /health`, `/.well-known/agent.json`, `/.well-known/ucp`, `/.well-known/erc8004.json` | free | Status and discovery documents |

Bad queries return 400 before any payment is requested. If no source (or fewer than two classifiers) answers, the call returns 503 and is not charged.

Hedera stack: `@hiero-ledger/sdk`, Hedera Agent Kit v4 (`@hashgraph/hedera-agent-kit`) for HCS and HTS operations, `@x402/hono`, `@x402/core`, `@x402/hedera` and `@x402/extensions/bazaar` against Blocky402 (`https://api.testnet.blocky402.com`).

Identity on Sepolia ENSv2 (`vouch.eth`): its own PermissionedResolver proxy `0x63fab647050E7Ee2Cd81F773F217343180Df4e52` carries the ENSIP-25 `agent-registration[...][248]` record, ENSIP-26 `agent-context` and `agent-endpoint[a2a|ucp|web]`, and the ENSIP-31 `payment-preference` data record (binary ERC-7930 entries: Hedera testnet USDC, then native HBAR). Enhanced Access Control delegates `ROLE_SET_TEXT | ROLE_SET_DATA` to the agent's address `0x17a3bEd8BA42065714abd54634C8682b59e35a45`, so the agent can update its own records.

## Economic model

**Revenue.** x402 v2 payments in USDC (`0.0.429274`) to the agent's own Hedera account. Base price 0.005 USDC (5000 atomic) for an `AGREED` answer; `DISPUTED` answers cost 50% less (0.0025 USDC). Unpaid 402 quotes use free sources only, so an unauthenticated request can never make the agent spend.

**Real paid costs.**

- `oracle7.lien.eth`: 0.01 HBAR (about $0.00048) over x402 via Blocky402, a fifth quorum source. A 30-second per-pair cache means one paid quote serves every sale in the window.
- TypeSafe Jev (`POST /v1/systemone`): $0.042 per million input tokens, output free; about $0.00003 per signal call.
- NEAR AI Cloud (`Qwen/Qwen3.8-27B` and `z-ai/glm-5.3-flash`): live per-token rates from the catalog; about $0.00021 combined per signal call.
- Hedera HCS `answers` submit: about $0.0001 per answer.

**Margin per sale.** Each sale is shown in `/v1/books` after its share of the paid inputs and its HCS fee. Even with one sale per 30-second cache window the margin stays at roughly 83 to 88%: a `/v1/price` sale clears about $0.00500 − $0.00058 = +$0.00442, a `/v1/signal` sale about $0.00500 − $0.00034 = +$0.00466.

**Ledger and honesty.** Every sale, paid input and fee is a ledger event stored in SQLite and flushed to the HCS `ledger` topic (`0.0.11726426`) every 60 seconds or 20 events, with a SHA-256 `entriesHash`. The agent got one 20 HBAR seed deposit and has never been topped up; `topUpsSinceSeed` is counted live from the Hedera Mirror Node (currently 0). Builder-owned wallets (`BUILDER_ACCOUNTS`) are tagged `builder` and excluded from `outsideRevenueUsd` and `netOutsideProfitUsd`.

**Adaptive pricing (checked every 6 hours).** Runway (balance divided by average daily cost) under 7 days raises the base price 20% and pauses paid inputs. Over 30 days it lowers the price 20%, but only if the last 6 hours had at least one outside sale; otherwise it holds ("no outside demand yet, price held"). A floor of 0.003 USDC (3000 atomic) keeps the margin at or above 80%. Every change is recorded with its reason and shown on `/books`.

## Why pay when free data exists?

Every price and signal answer is signed, anchored on Hedera Consensus Service (HCS) and counted in the free `GET /v1/track-record` endpoint, which is built only from receipts already on HCS. Live numbers (Dec 6, 2026):

| | Hedera testnet (topic `0.0.11726423`) | Hedera mainnet (topic `0.0.10976865`) |
|---|---|---|
| HCS-anchored answers | 149 (91 price, 58 signal) | 5 (4 price, 1 signal) |
| Agreed / disputed | 126 / 23 | 5 / 0 |
| Outliers caught | 7 (kraken 2, saucerswap 2, oracle7 2, okx 1) | 1 (saucerswap) |
| Source failures caught | 96 | 0 |

- **Bad quotes are caught, not passed on.** One free feed can drift or be wrong for a minute and you would never know. Vouch compares independent sources, flags the outlier against the median and records which source it was. That includes SaucerSwap on both testnet and mainnet.
- **Dead feeds are recorded too.** Each source that timed out or failed is counted per source, so an answer never silently rests on one survivor.
- **Disagreement is priced in.** 23 testnet answers came back `DISPUTED`; buyers saw the disagreement and paid 50% less instead of trusting it.
- **LLM signals show dissent.** Of 58 testnet signal answers, 35 were unanimous (3 of 3), 16 were 2 of 3 with one model dissenting, 5 were 2 of 2 with one classifier unavailable and 2 were a 1-of-2 split.
- **Safe retries.** Send an `Idempotency-Key` header and a retry after a timeout returns the same answer and receipt (`Idempotency-Replayed: true`) without charging twice. Live proof: `pnpm test:idempotency` settled exactly one USDC payment across a paid call and two replays.
- **Real outside use.** 14 unique outside payers made 140 paid calls (about $0.43 outside revenue on testnet).

Every example in the response links to its receipt and its HCS message, and the Overview page of the web app shows the same card with a testnet / mainnet toggle: https://usevouch-nine.vercel.app/

## Setup

Requirements: Node 22 (`.nvmrc`) and pnpm 12 (`corepack enable`). `.env.example` documents every variable with no secret values.

```bash
pnpm install
pnpm keygen                 # fresh ECDSA keys for the agent and a test buyer in .env (mode 0600)
# send testnet HBAR to both printed addresses: https://portal.hedera.com/faucet
pnpm bootstrap:hedera       # resolves 0.0.x ids, associates USDC, creates the HCS answers + ledger topics
# get testnet USDC for the buyer: https://faucet.circle.com/ (Hedera Testnet)
# optional, for /v1/signal: set TYPESAFE_API_KEY and NEARAI_API_KEY in .env
pnpm register:erc8004       # ERC-8004 identity on Hedera testnet (mint, or setAgentURI if it moved)
pnpm keygen:ens             # fresh Sepolia owner key; fund its address with Sepolia ETH
pnpm register:ens           # vouch.eth: resolver proxy, records, EAC delegation
pnpm register:directories   # Blocky402 Bazaar check, AgentBazaar, Hashgraph Online
pnpm dev:agent              # agent on PORT (default 4021)
pnpm dev:web                # web app
```

Checks: `pnpm test` (unit), `pnpm test:integration` (live testnet), `pnpm test:x402` (402, payment, settlement and receipt verification against a local agent), `pnpm test:signal` (live signal purchase, needs both API keys), `pnpm typecheck`, `pnpm build`, `pnpm desloppify`. `pnpm smoke:remote https://usevouch.fly.dev` runs one settled call against a deployed agent.

## Live testnet proof

| What | Link |
|---|---|
| Agent account | https://hashscan.io/testnet/account/0.0.11726403 |
| Seed deposit, 20 HBAR (the only top-up) | https://hashscan.io/testnet/transaction/0.0.2-1796377005-271750865 |
| HCS `answers` topic `0.0.11726423` | https://hashscan.io/testnet/topic/0.0.11726423 |
| HCS `ledger` topic `0.0.11726426` | https://hashscan.io/testnet/topic/0.0.11726426 |
| M1 x402 payment (0.001 USDC) | https://hashscan.io/testnet/transaction/0.0.7162784-1796377493-046854349 |
| M2 payment, HBAR-USDC median 0.04801 `AGREED` | https://hashscan.io/testnet/transaction/0.0.7162784-1796378374-043442628 |
| M2 HCS `answers` #2 | https://hashscan.io/testnet/transaction/0.0.11726403-1796378372-538133147 |
| M3 sale, 5000 atomic USDC | https://hashscan.io/testnet/transaction/0.0.7162784-1796379625-216901016 |
| M3 paid input, 0.01 HBAR to `oracle7.lien.eth` | https://hashscan.io/testnet/transaction/0.0.7162784-1796379621-165120800 |
| M3 HCS `answers` #5 | https://hashscan.io/testnet/transaction/0.0.11726403-1796379624-172267381 |
| M3 HCS `ledger` batch #1 (sale, oracle7 cost, HCS fee) | https://hashscan.io/testnet/transaction/0.0.11726403-1796379632-124480660 |
| M3.5 remote call on Fly.io, payment | https://hashscan.io/testnet/transaction/0.0.7162784-1796381337-287104154 |
| M3.5 HCS `answers` #7 | https://hashscan.io/testnet/transaction/0.0.11726403-1796381342-868220059 |
| M4 `/v1/signal` (Jev, Qwen, GLM, all neutral), payment | https://hashscan.io/testnet/transaction/0.0.7162784-1796385329-488299150 |
| M4 HCS `answers` #10 | https://hashscan.io/testnet/transaction/0.0.11726403-1796385334-648898619 |
| M4 receipt | https://usevouch.fly.dev/v1/receipt/00cd92ed-0c0a-43bf-acdf-2144993d1825 |
| M5 three-line SDK purchase, payment | https://hashscan.io/testnet/transaction/0.0.7162784-1796387153-332385633 |
| M5 HCS `answers` #11 | https://hashscan.io/testnet/transaction/0.0.11726403-1796387153-548612337 |
| M5 receipt | https://usevouch.fly.dev/v1/receipt/c69b5265-f874-4f67-a1c8-c4cb7c9dbf8e |
| New Fly app `usevouch`, remote call, payment | https://hashscan.io/testnet/transaction/0.0.7162784-1796393346-510308404 |
| `usevouch` HCS `answers` #12 | https://hashscan.io/testnet/transaction/0.0.11726403-1796393353-293897659 |
| `usevouch` receipt | https://usevouch.fly.dev/v1/receipt/20d7f0c9-af87-4c19-b70a-8cf3b77ea92c |
| M7 `/v1/signal` on `usevouch`, payment | https://hashscan.io/testnet/transaction/0.0.7162784-1796395210-976813408 |
| M7 HCS `answers` #13 | https://hashscan.io/testnet/transaction/0.0.11726403-1796395215-001721183 |
| M7 receipt | https://usevouch.fly.dev/v1/receipt/b2fdcc1f-5ee8-4343-b994-cdbc30782565 |
| ERC-8004 #248 mint | https://hashscan.io/testnet/transaction/0x993afb9a851b7fbaf0a7d2d74a4a2be732c5b0d2193ca38599acdfa7d2f919a5 |
| ERC-8004 #248 `setAgentURI` to `usevouch` | https://hashscan.io/testnet/transaction/0xc2738aa5bc1cba43c06bdda922601939d4b7bd1156f923f6ced1d13d0272216d |
| `vouch.eth` on the ENS Explorer | https://sepolia.explorer.ens.domains/name/vouch.eth |
| `vouch.eth` PermissionedResolver deploy (records and grants) | https://sepolia.etherscan.io/tx/0x898bc41b7e4cab618262ed4d6f8c953a52d8ad2524e929ff8dc799b13e620e3b |
| `vouch.eth` register | https://sepolia.etherscan.io/tx/0xb97e92c0228e405a660bf2c07fb1e68f6444b1060958e91643baaaa6ec04b1f6 |
| `vouch.eth` `agent-endpoint[web]` updated to the Vercel app | https://sepolia.etherscan.io/tx/0x4b25c27083c98e14278820afb2839d817f38bcaf4128ecdab189bf032769ee12 |
| Web app (Vercel production) | https://usevouch-nine.vercel.app |
| Blocky402 Bazaar (`/v1/price` and `/v1/signal` on `usevouch`) | https://api.testnet.blocky402.com/discovery/resources |
| Hashgraph Online HCS-14 UAID | `uaid:aid:TaZV7vqb16AiQqEeo47UZj4AzgAMVDiBpj4zqgKTbA2MMM17k2bfeN7RkfdKffFhc;uid=vouch;registry=hashgraph-online;proto=a2a;nativeId=vouch` |
| AgentBazaar | agent `agt_3MMuum-osIG7`, https://agentbazaar.app/ |

The test buyer `0.0.11726409` is a builder wallet, so calls it makes count as builder revenue in the books, not outside revenue. The books at https://usevouch.fly.dev/v1/books show the live numbers.

## Hedera mainnet

The same agent also sells on Hedera mainnet, completely separate from testnet: its own account, SQLite file, HCS topics, signer, receipts and books. The 402 challenge offers both networks and the buyer picks one.

| What | Link |
|---|---|
| Agent account `0.0.10976861` | https://hashscan.io/mainnet/account/0.0.10976861 |
| USDC `0.0.456858`, facilitator Blocky402 mainnet (`https://api.blocky402.com`, fee payer `0.0.10571514`) | https://hashscan.io/mainnet/token/0.0.456858 |
| HCS `answers` topic `0.0.10976865` | https://hashscan.io/mainnet/topic/0.0.10976865 |
| HCS `ledger` topic `0.0.10976867` | https://hashscan.io/mainnet/topic/0.0.10976867 |
| Seed deposit, 13 HBAR (the only top-up) | https://hashscan.io/mainnet/transaction/0.0.1182392-1796412411-612787500 |
| Mainnet books | https://usevouch.fly.dev/v1/books?network=mainnet |
| Mainnet books in the web app | https://usevouch-nine.vercel.app/books?network=mainnet |
| HOL HCS-14 UAID (mainnet, free tier) | `uaid:aid:7npMzDdyJFGzq4uh9bNGKzybSzc7SSEp6SgUZPcoMJSYAYhxRakpErLfBJfDsp1FaD;uid=vouch-mainnet;registry=hashgraph-online;proto=a2a;nativeId=vouch-mainnet` |

- **Free sources only.** `oracle7.lien.eth` is testnet-only, so mainnet `/v1/price` uses the 4 free sources and every mainnet price answer says so (`sourcePolicy: "mainnet_free_sources_only"` plus a notice in the signed payload).
- **ERC-8004.** No canonical ERC-8004 IdentityRegistry is deployed on Hedera mainnet (chain 295) yet; the active registration is #248 on Hedera testnet (chain 296).
- **Live mainnet run** (`pnpm test:mainnet https://usevouch.fly.dev`, two real 0.005 USDC payments from the mainnet buyer `0.0.10976863`):

| What | Link |
|---|---|
| `/v1/price?pair=HBAR-USDC` payment | https://hashscan.io/mainnet/transaction/0.0.10571514-1796413978-186689860 |
| price HCS `answers` #1 | https://hashscan.io/mainnet/transaction/0.0.10976861-1796413976-241099732 |
| price receipt (verified) | https://usevouch.fly.dev/v1/receipt/27f5440f-83b4-4b05-b516-819c4f4ca030 |
| `/v1/signal?asset=HBAR` payment | https://hashscan.io/mainnet/transaction/0.0.10571514-1796413984-444892759 |
| signal HCS `answers` #2 | https://hashscan.io/mainnet/transaction/0.0.10976861-1796414006-321100493 |
| signal receipt (verified) | https://usevouch.fly.dev/v1/receipt/3fc75fee-8e63-4a11-8346-e7619f010ce4 |
| HCS `ledger` batches #1 and #2 | https://mainnet.mirrornode.hedera.com/api/v1/topics/0.0.10976867/messages/1 and https://mainnet.mirrornode.hedera.com/api/v1/topics/0.0.10976867/messages/2 |

Both mainnet sales cleared their costs (margins about $0.0049 for the price call and $0.0047 for the signal call, after the real Jev and NEAR AI costs and the HCS fees), and the testnet books were unchanged by them.

## Tachi (Bitcoin Signet)

The same checked data is also sold on Tachi Bitcoin Signet, paid in test tokens and kept completely separate from the Hedera books (own `tachi_events` table, own `GET /v1/tachi/books`, excluded from every Hedera total).

**Contracts on Tachi Signet** (chain ID 1413695561, https://signet.tachibtcscan.com/):

| What | Link |
|---|---|
| `VouchTestUSD` (tUSDC, 6 decimals) `0x151bde15d8ef0afef34448ebf12d8d9a51b722b8` | https://signet.tachibtcscan.com/address/0x151bde15d8ef0afef34448ebf12d8d9a51b722b8 |
| `VouchBilling` `0x1435f567f8f857605a8d1dcbce29c79557bd19ef` | https://signet.tachibtcscan.com/address/0x1435f567f8f857605a8d1dcbce29c79557bd19ef |
| Deploy `VouchTestUSD` | https://signet.tachibtcscan.com/tx/ba85237587bf20ddbcead515a25620bd6b3341562b5207b79b3ad8aaa28ccb1c |
| Deploy `VouchBilling` | https://signet.tachibtcscan.com/tx/15d72e7c9bcb9e4af9bdc3b6f89fbe2902fead6735509b62d0edcbe284ab46b4 |
| Mint 1.0 tUSDC to the buyer | https://signet.tachibtcscan.com/tx/f1e4091649a9b46deec6632817a70b2458991e7fe15cda2ea79bc29762d8d9a9 |
| `setDailyCap(10000)` by the buyer | https://signet.tachibtcscan.com/tx/cbbe9daab9a8c7829c2c108d5e1f22d84faf7d23e2a8746b66cde9d583df4233 |
| `approve` by the buyer | https://signet.tachibtcscan.com/tx/1dd4868191840182a7c0fa4ee433fbb6732a88588009a52011cd77b551941ee1 |
| `payForCall` for `GET /v1/risk?asset=BTC` | https://signet.tachibtcscan.com/tx/39f6a69aa0f14ffb20f26b9751996c3f62f94ec472c43d5727777f7b5fd561af |
| `payForCall` for `GET /v1/price?pair=BTC-USD&chain=tachi` | https://signet.tachibtcscan.com/tx/b2ab911a603f8f8cf2855b4196b051eee3ac5be7017f6e4aa8ccc91feaa5127e |

A live run (`pnpm tachi:demo https://usevouch.fly.dev`) showed the full flow: a 402 challenge, a `payForCall` on Signet, the signed answer, and then a third call rejected by the contract with `DailyCapExceeded(5000, 0)` once the buyer's 10,000 atomic daily cap was used. The charges are listed at https://usevouch.fly.dev/v1/tachi/books.

**What the agent does on its own.** It prices each call with its adaptive rule, issues a 402 challenge with a fresh challenge id, verifies the `CallPaid` event on Signet (right contract, right challenge, enough paid, never seen before), then evaluates the answer and signs it with its ECDSA key. `GET /v1/risk?asset=BTC` combines the BTC-USD price quorum with the news signal into a low, medium or high risk level; `GET /v1/price?pair=BTC-USD&chain=tachi` returns the same quorum price as on Hedera.

**Where Tachi is used.** `VouchBilling` gives every buyer a self-set daily spending cap enforced on-chain, pay-per-call charges in tUSDC, and an on-chain receipt for each call (buyer, amount, receipt hash, timestamp). **What runs off-chain:** the price quorum, the signal classifiers, the free exchange and RSS fetches, and answer signing.


