import Link from "next/link";
import type { HederaNetworkParam } from "../lib/api";

export function NetworkSwitch({ basePath, active }: { basePath: string; active: HederaNetworkParam }) {
  return (
    <nav className="switch" aria-label="Hedera network">
      <Link href={basePath} className={active === "testnet" ? "active" : undefined}>
        Hedera testnet
      </Link>
      <Link href={`${basePath}?network=mainnet`} className={active === "mainnet" ? "active" : undefined}>
        Hedera mainnet
      </Link>
    </nav>
  );
}
