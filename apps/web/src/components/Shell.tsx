import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { HASHSCAN } from "../lib/api";
import { CopyButton } from "./CopyButton";
import { Nav } from "./Nav";
import { NetworkBadge } from "./NetworkBadge";

const AGENT_ACCOUNT = "0.0.11726403";
const ANSWERS_TOPIC = "0.0.11726423";
const LEDGER_TOPIC = "0.0.11726426";
const ENS_NAME = "vouch.eth";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <div className="wrap topbar-inner">
          <Link href="/" className="wordmark">
            Vouch
          </Link>
          <span className="chip mono">
            {ENS_NAME}
            <CopyButton text={ENS_NAME} />
          </span>
          <Suspense fallback={<span className="badge">Hedera testnet</span>}>
            <NetworkBadge />
          </Suspense>
          <Nav />
        </div>
      </header>
      <div className="wrap content">{children}</div>
      <footer className="footer">
        <div className="wrap footer-inner mono">
          <a href={`${HASHSCAN}/account/${AGENT_ACCOUNT}`}>Agent {AGENT_ACCOUNT}</a>
          <a href={`${HASHSCAN}/topic/${ANSWERS_TOPIC}`}>HCS answers {ANSWERS_TOPIC}</a>
          <a href={`${HASHSCAN}/topic/${LEDGER_TOPIC}`}>HCS ledger {LEDGER_TOPIC}</a>
          <a href={`https://sepolia.explorer.ens.domains/name/${ENS_NAME}`}>{ENS_NAME} (Sepolia)</a>
        </div>
      </footer>
    </>
  );
}
