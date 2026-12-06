import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { ENS_NAME, MAINNET, TESTNET } from "../lib/networks";
import { CopyButton } from "./CopyButton";
import { Nav } from "./Nav";
import { NetworkBadge } from "./NetworkBadge";

const FOOTER_ROWS = [
  { label: "Testnet", network: TESTNET },
  { label: "Mainnet", network: MAINNET },
];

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
          {FOOTER_ROWS.map(({ label, network }) => (
            <div key={label} className="footer-row">
              <span className="micro">{label}</span>
              <a href={`${network.hashScan}/account/${network.agent}`}>Agent {network.agent}</a>
              <a href={`${network.hashScan}/topic/${network.answers}`}>HCS answers {network.answers}</a>
              <a href={`${network.hashScan}/topic/${network.ledger}`}>HCS ledger {network.ledger}</a>
            </div>
          ))}
          <div className="footer-row">
            <a href={`https://sepolia.explorer.ens.domains/name/${ENS_NAME}`}>{ENS_NAME} (Sepolia)</a>
          </div>
        </div>
      </footer>
    </>
  );
}
