import { AGENT_URL } from "../../lib/api";
import type { MainnetInfo } from "../../lib/identity-types";

const MAINNET_HASHSCAN = "https://hashscan.io/mainnet";
const MAINNET_FEE_PAYER = "0.0.10571514";

export function MainnetCard({ mainnet }: { mainnet: MainnetInfo }) {
  const topic = (id: string | null) => (id ? <a href={`${MAINNET_HASHSCAN}/topic/${id}`}>{id}</a> : "n/a");
  return (
    <section className="card">
      <h2>Hedera mainnet</h2>
      <dl className="proof mono">
        <dt>Agent account</dt>
        <dd>
          <a href={`${MAINNET_HASHSCAN}/account/${mainnet.agentAccountId}`}>{mainnet.agentAccountId}</a>
        </dd>
        <dt>USDC</dt>
        <dd>{mainnet.usdcTokenId}</dd>
        <dt>HCS answers</dt>
        <dd>{topic(mainnet.hcsAnswersTopicId)}</dd>
        <dt>HCS ledger</dt>
        <dd>{topic(mainnet.hcsLedgerTopicId)}</dd>
        <dt>Facilitator</dt>
        <dd>
          {mainnet.facilitator} (feePayer {MAINNET_FEE_PAYER})
        </dd>
        <dt>Books</dt>
        <dd>
          <a href={`${AGENT_URL}/v1/books?network=mainnet`}>/v1/books?network=mainnet</a>
        </dd>
      </dl>
      <p className="muted">
        Mainnet answers use the 4 free sources only (oracle7.lien.eth is testnet-only). No canonical ERC-8004 IdentityRegistry is deployed on Hedera
        mainnet yet; active registration is #248 on Hedera testnet.
      </p>
    </section>
  );
}
