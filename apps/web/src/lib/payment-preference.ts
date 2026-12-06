import type { PaymentPreferenceEntry } from "./identity-types";

const USDC_TESTNET_EVM = "0x0000000000000000000000000000000000068cda";
const USDC_MAINNET_EVM = "0x000000000000000000000000000000000006f89a";

const CHAIN_LABELS: Record<string, string> = {
  "296": "Hedera testnet (chain 296)",
  "295": "Hedera mainnet (chain 295)",
};

const USDC_LABELS: Record<string, string> = {
  [USDC_TESTNET_EVM]: "USDC 0.0.429274",
  [USDC_MAINNET_EVM]: "USDC 0.0.456858",
};

export function describePaymentEntry(entry: PaymentPreferenceEntry): string {
  const chain = CHAIN_LABELS[entry.chainId] ?? `chain ${entry.chainId}`;
  if (entry.address === null) return `${chain} · native HBAR`;
  return `${chain} · ${USDC_LABELS[entry.address.toLowerCase()] ?? entry.address}`;
}
