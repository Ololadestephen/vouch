import { describe, expect, it } from "vitest";
import { describePaymentEntry } from "./payment-preference";

const entry = (chainId: string, address: string | null) => ({ version: 1, chainType: 0, chainId, address });

describe("describePaymentEntry", () => {
  it("labels the three published entries", () => {
    expect(describePaymentEntry(entry("296", "0x0000000000000000000000000000000000068cda"))).toBe("Hedera testnet (chain 296) · USDC 0.0.429274");
    expect(describePaymentEntry(entry("296", null))).toBe("Hedera testnet (chain 296) · native HBAR");
    expect(describePaymentEntry(entry("295", "0x000000000000000000000000000000000006f89a"))).toBe("Hedera mainnet (chain 295) · USDC 0.0.456858");
  });

  it("falls back to the raw chain and address for unknown entries", () => {
    expect(describePaymentEntry(entry("1", "0xabc"))).toBe("chain 1 · 0xabc");
    expect(describePaymentEntry(entry("1", null))).toBe("chain 1 · native HBAR");
  });
});
