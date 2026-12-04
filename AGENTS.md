# AGENTS.md: rules for the build agent (Vouch)

Read PLAN.md and DESIGN.md before any work. Do the milestones in order and stop at each gate for Stephen.

## Ground rules
- Build a fully working product, not a demo. No mocked payments, no hardcoded numbers, no fake data on screen. If something is not real yet, the UI says so.
- Plan first: M0 is a planning pass. Write what you verified into PLAN.md, then wait for approval before writing product code.
- Always commit. Commit after every working change, with small, descriptive commits, and never end a session with uncommitted work. Never commit something broken.
- Never commit notes, scratch files, `.env*`, keys, logs, private docs, or chat exports. Keep `.gitignore` up to date and check `git status` before every commit.
- The repo stays **private** while you build. Deploy nothing (no Vercel, no mainnet, no public endpoint) until Stephen approves. The Hedera prize requires a public repo, so it goes public at the submission gate, and only once Stephen says so.
- Tachi is a stretch goal: no Tachi work until the M1–M3 gates pass. Ask Stephen before the first contract deploy on Tachi Signet. Keep chain code behind adapters so the quorum engine has no chain-specific code, and keep Tachi test-token income out of the Hedera books.
- After the one seed deposit, never top up the agent's account. The brief wants an agent that keeps running on its own earnings.
- Add desloppify to the repo in M1 (as a dev dependency with a `pnpm desloppify` script). Run it before each milestone gate and fix what it reports. No dead code, no TODO dumps, no copy-paste duplicates.
- Disclose AI use honestly in the README. No code from before the event.

## Stack
- Node 22, TypeScript strict, pnpm workspaces: `apps/agent`, `apps/web`, `packages/client`.
- Hedera: import from `@hiero-ledger/sdk`. Use Hedera Agent Kit v4 for HCS/HTS. Check docs.hedera.com, Hedera Skills (github.com/hedera-dev/hedera-skills) and the Scaffold HBAR templates before using any API. Write "Hedera testnet", "HBAR".
- x402: Blocky402 facilitator, `https://api.testnet.blocky402.com` (testnet). Network id `hedera:testnet`.
- Tachi (stretch): Solidity on Tachi Bitcoin Signet, using the Tachi docs, npm packages and MCP. Get test funds from the Signet faucet.
- Accounts: ECDSA key with the EVM address set at creation.
- Tests: vitest. Each quorum rule, the pricing rule and the ledger math need unit tests. The x402 flow gets one integration test against testnet.

## Secrets
- All keys come from env vars, documented in `.env.example` with no values.
- Builder-owned wallets go in `BUILDER_ACCOUNTS` so `/books` can leave them out of outside revenue.

## Done means
- The milestone gate in PLAN.md is met, tests are green, desloppify is clean, the README is updated, and the work is committed.
- Report to Stephen: what works, the proof links (HashScan / HCS), and what is next.
