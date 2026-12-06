import { AGENT_URL } from "../../lib/api";
import type { Directory } from "../../lib/identity-types";
import { BLOCKY402_BAZAAR_MAINNET, HCS14_UAID_MAINNET, holAgentUrl } from "../../lib/networks";

const DOCUMENTS = [
  { name: "A2A Agent Card", path: "/.well-known/agent.json" },
  { name: "UCP manifest", path: "/.well-known/ucp" },
  { name: "ERC-8004 registration", path: "/.well-known/erc8004.json" },
];

export function DirectoriesCard({ directories }: { directories: Directory[] | null }) {
  return (
    <section className="card">
      <h2>Discoverability</h2>
      {directories === null ? (
        <p className="muted">The directory list is unavailable right now.</p>
      ) : (
        <ul className="plain">
          {directories.map((directory) => (
            <li key={directory.name}>
              <a href={directory.url}>{directory.name} (testnet)</a>
              {directory.uaid ? <span className="mono muted"> · {directory.uaid.slice(0, 24)}…</span> : null}
              {directory.agentId ? <span className="mono muted"> · {directory.agentId}</span> : null}
              {directory.resources ? <div className="mono muted wrap-text">{directory.resources.join("  ")}</div> : null}
            </li>
          ))}
        </ul>
      )}
      <ul className="plain">
        <li>
          <a href={BLOCKY402_BAZAAR_MAINNET}>Blocky402 Bazaar (mainnet)</a>
          <div className="mono muted wrap-text">
            {AGENT_URL}/v1/price  {AGENT_URL}/v1/signal
          </div>
        </li>
        <li>
          <a href={holAgentUrl(HCS14_UAID_MAINNET)}>Hashgraph Online (mainnet)</a>
          <span className="mono muted"> · {HCS14_UAID_MAINNET.slice(0, 24)}…</span>
        </li>
      </ul>
      <h3>Machine-readable documents</h3>
      <ul className="plain">
        {DOCUMENTS.map((doc) => (
          <li key={doc.path}>
            <a href={`${AGENT_URL}${doc.path}`}>{doc.name}</a> <span className="mono muted">{doc.path}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
