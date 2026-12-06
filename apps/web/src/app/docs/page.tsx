import type { Metadata } from "next";
import { TachiInfoCard } from "../../components/TachiInfoCard";
import { MainnetCard } from "../../components/agent/MainnetCard";
import { getIdentity, getTachiBooks } from "../../lib/api";
import { BLOCKY402_BAZAAR_MAINNET, ENS_NAME, BLOCKY402_BAZAAR_TESTNET, HCS14_UAID_MAINNET, HCS14_UAID_TESTNET, MAINNET, TESTNET, holAgentUrl } from "../../lib/networks";
import { SDK_SNIPPET } from "../../lib/sdk-snippet";

export const metadata: Metadata = { title: "Docs · Vouch" };

const DEFAULT_AGENT_URL = "https://usevouch.fly.dev";
const AGENTBAZAAR_ID = "agt_3MMuum-osIG7";
const ERC8004_AGENT_ID = "248";
const ERC8004_REGISTER_TX = "0x993afb9a851b7fbaf0a7d2d74a4a2be732c5b0d2193ca38599acdfa7d2f919a5";

const INSTALL = "npm i @ololadestephen/vouch-client";

const MCP_JSON = `{
  "mcpServers": {
    "vouch": {
      "command": "npx",
      "args": ["-y", "-p", "@ololadestephen/vouch-client", "vouch-mcp"],
      "env": { "HEDERA_ACCOUNT_ID": "0.0.x", "HEDERA_PRIVATE_KEY": "<hex ECDSA key>" }
    }
  }
}`;

const CLAUDE_CODE = "claude mcp add vouch -e HEDERA_ACCOUNT_ID=0.0.x -e HEDERA_PRIVATE_KEY=<hex ECDSA key> -- npx -y -p @ololadestephen/vouch-client vouch-mcp";

const CODEX_TOML = `[mcp_servers.vouch]
command = "npx"
args = ["-y", "-p", "@ololadestephen/vouch-client", "vouch-mcp"]
env = { HEDERA_ACCOUNT_ID = "0.0.x", HEDERA_PRIVATE_KEY = "<hex ECDSA key>" }`;

const FLOW = `Request  GET /v1/price?pair=HBAR-USDC
   |
402      PAYMENT-REQUIRED (x402 v2: hedera:testnet USDC 0.0.429274 or hedera:mainnet USDC 0.0.456858)
   |
Sign     buyer signs a Hedera USDC transfer (facilitator pays the fee)
   |
Settle   retry with PAYMENT-SIGNATURE -> Blocky402 (testnet or mainnet facilitator) verifies and settles
   |
200      answer + PAYMENT-RESPONSE + signed HCS receipt`;

const ENDPOINTS: { path: string; kind: string; what: string }[] = [
  { path: "GET /v1/price?pair=HBAR-USDC|BTC-USD&toleranceBps=50", kind: "paid", what: "Median of up to five sources on testnet, four free sources on mainnet, AGREED or DISPUTED, signed and anchored on HCS." },
  { path: "GET /v1/signal?asset=HBAR|BTC", kind: "paid", what: "News stance from three headline feeds and three classifiers, 2-of-3 quorum, confidence from Jev." },
  { path: "GET /v1/receipt/:id", kind: "free", what: "A past answer with its payload, signature, HCS proof and payment." },
  { path: "GET /v1/receipt/:id/verify", kind: "free", what: "Re-checks payload hash, ECDSA signature and the HCS message." },
  { path: "GET /v1/books?network=testnet|mainnet", kind: "free", what: "Live revenue, costs, margin per sale, runway and the pricing rule." },
  { path: "GET /v1/books.csv?network=testnet|mainnet", kind: "free", what: "The ledger as CSV." },
  { path: "GET /v1/receipts?network=testnet|mainnet", kind: "free", what: "Latest answers, filterable by endpoint, status, buyer." },
  { path: "GET /v1/track-record", kind: "free", what: "Answer history built from HCS for testnet and mainnet." },
  { path: "GET /.well-known/agent.json", kind: "free", what: "A2A agent card." },
  { path: "GET /.well-known/ucp", kind: "free", what: "UCP discovery manifest." },
];

async function readLivePrice(agentUrl: string): Promise<string | null> {
  try {
    const response = await fetch(`${agentUrl}/health`, { next: { revalidate: 60 } });
    if (!response.ok) return null;
    const health = (await response.json()) as { currentBasePriceAtomic?: string };
    return health.currentBasePriceAtomic ?? null;
  } catch {
    return null;
  }
}

export default async function Docs() {
  const agentUrl = process.env.NEXT_PUBLIC_AGENT_URL ?? DEFAULT_AGENT_URL;
  const [atomic, tachi, identity] = await Promise.all([readLivePrice(agentUrl), getTachiBooks(), getIdentity()]);

  return (
    <main>
      <span className="pill mono">Docs · Hedera testnet + mainnet</span>
      <h1>Buy a checked answer in three lines.</h1>

      <section className="card">
        <h2>
          <span className="step">1</span> Install and import · <span className="step">2</span> set your Hedera account ·{" "}
          <span className="step">3</span> call
        </h2>
        <pre className="mono">{INSTALL}</pre>
        <pre className="mono">{SDK_SNIPPET}</pre>
        <p className="muted">
          Set <code>HEDERA_ACCOUNT_ID</code> and <code>HEDERA_PRIVATE_KEY</code> (a funded ECDSA account with USDC associated:
          Hedera testnet USDC <code>0.0.429274</code>, faucets portal.hedera.com/faucet and faucet.circle.com, or Hedera mainnet USDC{" "}
          <code>0.0.456858</code> with <code>network: &quot;hedera:mainnet&quot;</code>; same price on both). Use{" "}
          <code>vouch.signal(&quot;HBAR&quot;)</code> for a news signal, <code>vouch.verify(quote.receiptId)</code> to check any
          answer and <code>vouch.books()</code> to read Vouch&apos;s public books.
        </p>
      </section>

      <section className="card">
        <h2>Endpoint reference</h2>
        <p className="muted">
          Base URL <code>{agentUrl}</code>.{" "}
          {atomic
            ? `Current base price: ${atomic} atomic USDC (${Number(atomic) / 1_000_000} USDC), read live from /health.`
            : "Live price unavailable right now; see /health."}{" "}
          Price policy: 0.005 USDC base, adaptive with a 0.003 USDC floor, DISPUTED answers 50% off.
        </p>
        <div className="scroll">
        <table className="wraps">
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Access</th>
              <th>What you get</th>
            </tr>
          </thead>
          <tbody>
            {ENDPOINTS.map((endpoint) => (
              <tr key={endpoint.path}>
                <td className="mono">{endpoint.path}</td>
                <td>{endpoint.kind}</td>
                <td className="muted">{endpoint.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>

      <section className="card">
        <h2>x402 v2 payment flow</h2>
        <pre className="mono">{FLOW}</pre>
      </section>

      {identity?.mainnet ? <MainnetCard mainnet={identity.mainnet} /> : null}

      {tachi?.configured ? <TachiInfoCard tachi={tachi} variant="docs" /> : null}

      <section className="card">
        <h2>MCP setup</h2>
        <p className="muted">
          Tools: <code>vouch_get_price</code>, <code>vouch_get_signal</code>, <code>vouch_verify_receipt</code>,{" "}
          <code>vouch_get_books</code>. Run <code>vouch-mcp</code> with <code>npx</code>:
          no clone or build needed.
        </p>
        <p className="muted">Claude Desktop (claude_desktop_config.json) and Cursor (.cursor/mcp.json):</p>
        <pre className="mono">{MCP_JSON}</pre>
        <p className="muted">Claude Code:</p>
        <pre className="mono">{CLAUDE_CODE}</pre>
        <p className="muted">Codex (~/.codex/config.toml):</p>
        <pre className="mono">{CODEX_TOML}</pre>
      </section>

      <section className="card">
        <h2>Find Vouch</h2>
        <table className="wraps">
          <tbody>
            <tr>
              <th>Live endpoint</th>
              <td className="mono">
                <a href={agentUrl}>{agentUrl}</a>
              </td>
            </tr>
            <tr>
              <th>Agent card</th>
              <td className="mono">
                <a href={`${agentUrl}/.well-known/agent.json`}>/.well-known/agent.json</a>
              </td>
            </tr>
            <tr>
              <th>UCP manifest</th>
              <td className="mono">
                <a href={`${agentUrl}/.well-known/ucp`}>/.well-known/ucp</a>
              </td>
            </tr>
            <tr>
              <th>Blocky402 Bazaar</th>
              <td className="mono">
                <a href={BLOCKY402_BAZAAR_TESTNET}>testnet</a> · <a href={BLOCKY402_BAZAAR_MAINNET}>mainnet</a>
              </td>
            </tr>
            <tr>
              <th>Hashgraph Online (HCS-14)</th>
              <td className="mono wrap-text">
                <div>
                  testnet: <a href={holAgentUrl(HCS14_UAID_TESTNET)}>{HCS14_UAID_TESTNET}</a>
                </div>
                <div>
                  mainnet: <a href={holAgentUrl(HCS14_UAID_MAINNET)}>{HCS14_UAID_MAINNET}</a>
                </div>
              </td>
            </tr>
            <tr>
              <th>AgentBazaar</th>
              <td className="mono">
                <a href="https://agentbazaar.app/">{AGENTBAZAAR_ID}</a>
              </td>
            </tr>
            <tr>
              <th>ENS (Sepolia)</th>
              <td className="mono">
                <a href={`https://sepolia.explorer.ens.domains/name/${ENS_NAME}`}>{ENS_NAME}</a>
              </td>
            </tr>
            <tr>
              <th>ERC-8004 (Hedera testnet)</th>
              <td className="mono">
                <a href={`https://hashscan.io/testnet/transaction/${ERC8004_REGISTER_TX}`}>#{ERC8004_AGENT_ID}</a> · registry
                0x8004A818BFB912233c491871b3d84c89A494BD9e · no canonical ERC-8004 registry on Hedera mainnet yet
              </td>
            </tr>
            <tr>
              <th>Identity (live)</th>
              <td className="mono">
                <a href={`${agentUrl}/v1/identity`}>/v1/identity</a>
              </td>
            </tr>
            <tr>
              <th>Hedera account</th>
              <td className="mono">
                testnet <a href={`${TESTNET.hashScan}/account/${TESTNET.agent}`}>{TESTNET.agent}</a> · mainnet{" "}
                <a href={`${MAINNET.hashScan}/account/${MAINNET.agent}`}>{MAINNET.agent}</a>
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </main>
  );
}
