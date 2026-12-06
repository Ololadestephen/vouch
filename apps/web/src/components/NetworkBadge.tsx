"use client";

import { usePathname, useSearchParams } from "next/navigation";

const NETWORK_SCOPED = new Set(["/", "/books", "/receipts"]);

export function NetworkBadge() {
  const pathname = usePathname();
  const mainnet = useSearchParams().get("network") === "mainnet";
  if (!NETWORK_SCOPED.has(pathname)) return <span className="badge">Hedera testnet + mainnet</span>;
  return <span className="badge">{mainnet ? "Hedera mainnet" : "Hedera testnet"}</span>;
}
