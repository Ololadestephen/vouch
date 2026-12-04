# Vouch: product and UI design spec

## Who sees what
- **Buyer agent / its developer**: wants the endpoint, the price, and 3 lines of code.
- **Judge (Hedera, ENS)**: wants proof in under 10 seconds that the agent earns from outsiders, pays for its own inputs, and that its answers can be checked.
- **Stephen**: wants to see runway and prices at a glance.

Design principle: **every number is a link to its proof** (HashScan transaction, HCS message, ENS record). Nothing on screen is decorative.

## Visual language
- Mood: a calm financial terminal. Precise, not flashy.
- Colors: background `#0B0D10`, surface `#14171C`, border `#232830`, text `#E6E8EB`, muted `#8A93A0`, accent `#4FD1C5` (agreed / profit), warning `#F6AD55` (disputed / low runway), danger `#FC8181` (loss / error).
- Type: Inter for UI. JetBrains Mono for numbers, hashes, ids and code. Numbers are right-aligned and use tabular figures.
- Layout: 12-column grid, max width 1200px, 24px gutters, 8px spacing scale, 12px card radius, 1px borders, no shadows.
- Motion: only for live updates (a new row slides in, a number ticks). Respect reduced-motion settings.
- Status pill: `AGREED` in accent, `DISPUTED` in warning, `PENDING` in muted.

## Global shell
- Top bar: Vouch wordmark, the ENS name (`vouch.eth` or the registered name) with a copy button, network badge (`Hedera testnet`), nav (Overview, Books, Receipts, Docs, Agent).
- Footer: agent account id, HCS topic ids, repo link (once public).

## Pages

### 1. Overview `/` (what a judge sees first)
- Hero: "Market data an agent can check, from an agent that pays its own way." A one-line subtitle on how it works.
- **KPI strip** (4 cards, live): Net outside profit (the biggest number, since the brief says the healthiest books win), Outside revenue (USDC), Costs (USDC), Runway (days). Each card links to `/books`.
- KPIs show Hedera only (the books judged for Most Profitable). If T1 shipped, a small chip under them reads "Also sold on Bitcoin via Tachi" and links to `/books#tachi`.
- Small line under the strip: "Seeded once on <date>. No top-ups since.", linked to the seed transaction.
- Second strip: Paid calls today, Unique outside payers, Agreement rate, Current price per call.
- Left (8 cols): **Live answers** feed: time, endpoint, pair or asset, value, status pill, buyer (short account id), price paid, then "receipt →".
- Right (4 cols): **Try it**: a curl / SDK snippet with tabs, plus "Buy one call" (connect a Hedera wallet, pay, see the result inline).
- Empty state: "No paid calls yet". Never fill it with fake rows.

### 2. Books `/books`
- Chart: cumulative revenue against cumulative costs over the demo period, with the net shaded.
- Table: time, type (revenue / cost / fee), counterparty, amount, memo, HashScan link, HCS ledger sequence. Builder-owned wallets get a `builder` tag and are left out of outside revenue.
- Side panel: the pricing rule in plain words, the last 5 automatic price changes, and why each happened ("runway fell below 5 days").
- If T1 shipped, a separate **Tachi (Bitcoin Signet)** section (`#tachi`) shows test-token charges, daily-cap rejections and receipt hashes, linked to the Signet explorer. It is never added into the Hedera totals.
- Export CSV.

### 3. Receipt `/receipts/:id`
- Header: endpoint, query, final value, status pill, timestamp.
- Sources table: source, value, deviation from the median, fetched at, source hash. Outliers are highlighted.
- For `/signal`: the 3 model votes, each with a one-line reason, and the majority.
- Chain badge (`Hedera testnet` or `Tachi Signet`). Explorer links go to HashScan or the Signet explorer to match.
- Proof box: payload hash, signature, signer key, HCS topic and sequence number (linked), payment transaction (linked).
- **Verify** button: re-checks the signature and the HCS hash in the browser, then shows a check or a cross.

### 4. Receipts list `/receipts`
- Filterable list (endpoint, status, buyer, date) of the same rows as the live feed.

### 5. Docs `/docs`
- 3-step quickstart: install the client, set the wallet, call `price()`.
- Endpoint reference: path, params, current price, response example, quorum rule.
- x402 flow diagram: request → 402 → pay via Blocky402 → answer + receipt.
- MCP setup for Claude, Cursor and Codex.
- If T1 shipped, a Tachi section: the contract address, setting an allowance, and paying per call in the test ERC-20.
- "Find us": ENS name, agent card URL, ERC-8004 id.

### 6. Agent `/agent`
- Identity card: ENS name, the resolved text records (ENSIP-25 registry link, ENSIP-26 endpoint, ENSIP-31 payment preference), ERC-8004 or HCS-14 id, Hedera account.
- Policy: data sources used, tolerance, pricing rule, which inputs it pays for and how much.
- If T1 shipped, the Tachi contract address and the buyer's daily cap rule.
- Discoverability: where Vouch is listed (UCP or a directory), with links.
- Health: uptime, last answer, source availability.

## Components
KPI card, status pill, hash chip (shortened, with copy and link), HashScan link, live feed row, sources table, proof box, code tabs, line chart, connect-wallet button (HashPack / WalletConnect).

## Responsive
- Under 768px the KPIs stack 2 by 2, the feed becomes cards, and tables scroll sideways with the first column pinned.

## Demo-critical screens (polish these first)
Overview KPIs, then the Receipt verify flow, then the Books chart.
