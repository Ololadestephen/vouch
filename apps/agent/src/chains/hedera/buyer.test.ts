import type { PaymentRequirements } from "@x402/core/types";
import { describe, expect, it } from "vitest";
import { onlyNetwork } from "./buyer.js";

const requirement = (network: string, payTo: string) => ({ scheme: "exact", network, payTo, asset: "usdc", amount: "5000" }) as PaymentRequirements;
const accepts = [requirement("hedera:testnet", "0.0.1001"), requirement("hedera:mainnet", "0.0.10976861")];

describe("onlyNetwork", () => {
  it("keeps only the requirement for the buyer's network", () => {
    expect(onlyNetwork("hedera:mainnet")(2, accepts).map((r) => r.payTo)).toEqual(["0.0.10976861"]);
    expect(onlyNetwork("hedera:testnet")(2, accepts).map((r) => r.payTo)).toEqual(["0.0.1001"]);
  });

  it("returns nothing when the seller does not offer that network", () => {
    expect(onlyNetwork("hedera:mainnet")(2, accepts.slice(0, 1))).toEqual([]);
  });
});
