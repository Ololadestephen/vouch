"use client";

import { useSearchParams } from "next/navigation";

export function NetworkBadge() {
  const mainnet = useSearchParams().get("network") === "mainnet";
  return <span className="badge">{mainnet ? "Hedera mainnet" : "Hedera testnet"}</span>;
}
