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

Free endpoints: `GET /v1/receipt/:id` (verify a past answer: signature, HCS sequence number, HashScan link), `GET /v1/books` (live P&L), `GET /.well-known/agent.json` (agent card).

Every paid answer:
1. Signed by the agent's ECDSA key, over the payload plus a timestamp.
2. Its hash is written to the HCS `answers` topic, and its receipt id is returned.
3. Disputed answers are still returned, but at a lower price, and flagged so buyers can choose not to act on them.

## Money model (the books)

- **Revenue**: x402 payments to the agent's own Hedera account, from outside buyers.
- **Costs**: the agent pays for its own inputs on Hedera via x402 (at least one paid data or inference source bought from another Hedera x402 seller, e.g. Router402 or rentanllm), plus HCS fees. Free upstream sources (Pyth Hermes, the SaucerSwap pool through the mirror node, public price APIs, free OpenRouter models) keep the margin positive.
- **Ledger**: every revenue and cost event is written to the HCS `ledger` topic and shown on `/books`, with HashScan links.
- **Adaptive pricing**: price per call follows runway (balance divided by average daily cost). If runway is low, prices go up and the optional paid inputs pause. If runway is healthy, prices drop to win volume. Rules are public on `/agent`.
- **Honesty**: wallets owned by the builder are labelled on `/books` and left out of the "outside revenue" number.

## Architecture

- `apps/agent`: Node 22 + TypeScript service (Hono or Express). x402 middleware with the Blocky402 facilitator, quorum engine, signer, HCS writer, pricing loop, and a cost buyer (x402 client).
- `apps/web`: Next.js app for the pages in DESIGN.md. It reads the agent API and the mirror node.
- `packages/client`: a 3-line buyer SDK plus an MCP server, so other teams can plug in quickly.
- Hedera: `@hiero-ledger/sdk` (not `@hashgraph/sdk`), Hedera Agent Kit v4 for HCS/HTS tools, `hedera:testnet` first.
- Identity: ERC-8004 registration on Hedera (as shown in Jake Hall's Agentic Markets workshop), or HCS-14 if no registry is deployed. ENSv2 name on Sepolia with ENSIP-25 (registry link), ENSIP-26 (agent endpoint records) and ENSIP-31 (pay in USDC on Hedera) text records.
- Tachi (stretch): `contracts/tachi`, a Solidity `VouchBilling` contract on Tachi Bitcoin Signet (buyer allowance with a daily cap, a pay-per-call charge in a test ERC-20, and a receipt hash per answer), plus a Tachi payment adapter in `apps/agent` for `GET /v1/price?pair=BTC-USD` and `GET /v1/risk?asset=BTC`, which use the same quorum engine. Tachi income is test tokens and gets its own section of the books. It is never mixed into the Hedera numbers judged for Most Profitable.
- Storage: SQLite for the cache and receipts index. HCS is the source of truth.

## Milestones and gates (Dec 4 to 10, solo)

| # | When | Deliverable | Gate (must be true before the next milestone starts) |
|---|---|---|---|
| M0 | Dec 4 | **Plan agent**: confirm the submission deadline on the hacker dashboard (the info page said Sun Dec 6, 12:00 pm EST, but the event runs Dec 3 to 10), the Blocky402 testnet flow, the testnet USDC token id, the ERC-8004 registry on Hedera, the ENSIP-25/26/31 key formats, which paid Hedera x402 sellers exist, and what UCP is and which agent directories on Hedera Vouch can list in. For Tachi: the Signet RPC and chain id, the faucet, which test ERC-20 to charge in, whether an x402 facilitator exists on Tachi or Vouch settles payments itself, the Tachi npm packages and MCP, and the rest of the prize rules (Tachi docs, workshop video, Telegram). Ask Stephen early whether to fund a small mainnet run (an extra-points item). Write the findings into PLAN.md. | Stephen approves the plan. |
| M1 | Dec 4 | Monorepo with AGENTS.md and desloppify set up and committed, agent account, HCS `answers` and `ledger` topics, one paid `/v1/price` returning a stub behind x402 | A real testnet x402 payment settles and shows on HashScan. |
| M2 | Dec 5 | Quorum price engine (3+ sources), signing, receipts, `/v1/receipt/:id` | Tests pass, including the disputed case. A receipt verifies against HCS. |
| M3 | Dec 5 | Cost side: the agent buys at least one input over x402; ledger events; `/v1/books`; adaptive pricing loop | The ledger shows both revenue and cost transactions on HashScan. |
| T1 (stretch) | Dec 6 | **Tachi lane**, started only once the M1–M3 gates pass on time: deploy `VouchBilling` on Tachi Signet, add the Tachi payment adapter, BTC price and risk endpoints, and a small buyer agent script for the E2E flow. | A buyer agent's 402 → pay → answer flow works on Signet, its charge and receipt show on the Signet explorer, and the daily cap rejects an over-limit call. If T1 is not done by end of Dec 7, drop it and submit with 2 partner prizes. |
| M4 | Dec 6 | `/v1/signal` (3 feeds, 3 models, 2-of-3 vote) | Tests pass. Each answer has source hashes. |
| M5 | Dec 6 | Buyer SDK, MCP server, agent card, docs page, plus a listing in UCP or an agent directory so other agents can find Vouch. Outreach to Smartest DeFi teams in the ETHGlobal and Hedera Discords starts the same day. | An outside wallet can buy a call by following the docs alone. Vouch shows up in the directory. |
| M6 | Dec 7 | Identity: ERC-8004 (or HCS-14) plus the ENS name and text records | The ENS name resolves on Sepolia and its records point to the live endpoint. |
| M7 | Dec 7–8 | Web app per DESIGN.md | Every number on screen links to a HashScan or HCS proof. |
| M8 | Dec 8–9 | Hardening, desloppify pass, README (setup, architecture, economic model), demo video under 4 minutes (hard limit 5) that shows Vouch both earning and spending | Clean repo, all tests green, README complete. |
| M9 | by the confirmed deadline | Submission: Hedera + ENS, plus Tachi if T1 passed | Stephen approves the submission. The repo **must be public** to qualify, so making it public, plus any deploy or mainnet move, happens at this gate once he approves. |

Stretch, in order: mainnet with real revenue (an extra-points item, only with Stephen's approval), Smartest DeFi trader that buys from Vouch, more pairs.

## Demo script (3 minutes)

1. 0:00 The problem: one bad price feed and an agent trades on a lie.
2. 0:20 An outside agent calls `/v1/price`, gets a 402, pays, and gets the answer. Show the HashScan transaction.
3. 0:50 The receipt page: three sources, the vote, the signature, the HCS entry. Click verify.
4. 1:20 A disputed case: one source drifts, Vouch flags it and charges less.
5. 1:50 The books: outside revenue against costs, the agent paying for its own input, runway, and a price change made on its own.
6. 2:30 Identity: the ENS name resolves to the endpoint and the ERC-8004 id. Count of outside agents that paid.
7. 2:40 (if T1 shipped) The same check sold on Bitcoin: a buyer agent pays Vouch on Tachi Signet, and the receipt shows on the Signet explorer.
8. 2:55 Vision: a checked-data layer for every agent, on Hedera first.

## Risks

- **Outside buyers are the hardest part.** Start outreach at M5, make integration take 3 lines, and keep calls cheap.
- **Deadline ambiguity.** M0 confirms it. If it really is Dec 6, cut M4 and M7 to the essentials.
- **A second chain costs time.** Tachi waits until the Hedera core works, shares the quorum engine, and is cut at the end of Dec 7 if it isn't finished.
- **No budget for paid model credits.** Use free models upstream. The one paid input is bought over x402 on Hedera with testnet USDC from the faucet.
