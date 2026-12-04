import { evaluatePriceQuorum } from "../quorum/engine.js";
import type { SourceFetcher } from "../quorum/sources.js";
import type { ReceiptsStore } from "../storage/receipts-db.js";
import type { BalanceReader } from "./types.js";

const RECENT_RECEIPTS = 50;

export function createBalanceReader(input: {
  readAccount: () => Promise<{ usdc: number; hbar: number }>;
  receipts: ReceiptsStore;
  freeSources: SourceFetcher;
  countTopUpsSinceSeed?: () => Promise<number | null>;
}): BalanceReader {
  return {
    countTopUpsSinceSeed: input.countTopUpsSinceSeed,

    async readBalances() {
      const { usdc, hbar } = await input.readAccount();
      return { balanceUsdc: usdc, balanceHbar: hbar };
    },

    async getHbarPriceUsd() {
      const recent = input.receipts
        .list({ endpoint: "/v1/price", limit: RECENT_RECEIPTS })
        .find((receipt) => receipt.query === "HBAR-USDC");
      if (recent) return recent.price;
      const { samples } = await input.freeSources("HBAR-USDC");
      return evaluatePriceQuorum({ pair: "HBAR-USDC", samples }).price;
    },
  };
}
