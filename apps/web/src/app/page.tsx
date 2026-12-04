const agentUrl = process.env.NEXT_PUBLIC_AGENT_URL;

export default function Home() {
  return (
    <main>
      <span className="pill mono">M6 · identity · Hedera testnet</span>
      <p>
        <a href="/docs">Docs: buy a checked answer in three lines →</a>
      </p>
      <h1>Market data an agent can check, from an agent that pays its own way.</h1>
      <p className="muted">
        Vouch asks independent sources, answers only when they agree, signs the answer and writes its fingerprint to
        Hedera. Buyers pay per call over x402.
      </p>
      <section className="card">
        <h2>Status</h2>
        <p className="muted">
          Milestone 6 adds on-chain identity (ERC-8004 on Hedera testnet, ENS on Sepolia, read it at <code>/v1/identity</code>). Milestone 5 is live in code: a three-line buyer SDK, an MCP server and directory listings. <code>/v1/price</code> and{" "}
          <code>/v1/signal</code> answers are quorum-checked, signed and anchored on Hedera, and every sale and cost goes into public books at <code>/v1/books</code>. The
          signal endpoint needs its classifier API keys on the server, so check <code>/health</code> for what is
          configured. The dashboard pages arrive in later milestones. No numbers are shown here until they are real.
        </p>
      </section>
      <section className="card">
        <h2>Live API</h2>
        {agentUrl ? (
          <ul className="mono">
            <li>
              <a href={`${agentUrl}/health`}>{agentUrl}/health</a>
            </li>
            <li>
              <a href={`${agentUrl}/.well-known/agent.json`}>{agentUrl}/.well-known/agent.json</a>
            </li>
            <li>
              <a href={`${agentUrl}/.well-known/ucp`}>{agentUrl}/.well-known/ucp</a>
            </li>
            <li>{agentUrl}/v1/price?pair=HBAR-USDC (paid, x402)</li>
            <li>
              <a href={`${agentUrl}/v1/books`}>{agentUrl}/v1/books</a> (free)
            </li>
            <li>{agentUrl}/v1/signal?asset=HBAR (paid, x402)</li>
            <li>{agentUrl}/v1/receipt/:id (free)</li>
          </ul>
        ) : (
          <p className="muted">
            No agent endpoint configured. Set <code>NEXT_PUBLIC_AGENT_URL</code> to the running agent to link its API
            here.
          </p>
        )}
      </section>
    </main>
  );
}
