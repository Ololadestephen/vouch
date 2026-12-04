const agentUrl = process.env.NEXT_PUBLIC_AGENT_URL;

export default function Home() {
  return (
    <main>
      <span className="pill mono">M2 · live quorum + receipts · Hedera testnet</span>
      <h1>Market data an agent can check, from an agent that pays its own way.</h1>
      <p className="muted">
        Vouch asks independent sources, answers only when they agree, signs the answer and writes its fingerprint to
        Hedera. Buyers pay per call over x402.
      </p>
      <section className="card">
        <h2>Status</h2>
        <p className="muted">
          Milestone 2 is live in code: <code>/v1/price</code> asks four independent sources, answers AGREED or DISPUTED,
          signs the answer and anchors it on an HCS topic. Payments settle through Blocky402 on Hedera testnet. The
          books, KPIs and receipt pages arrive in later milestones. No numbers are shown here until they are real.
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
