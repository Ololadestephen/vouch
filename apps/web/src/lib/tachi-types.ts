export type TachiEventRow = {
  id: number;
  timestamp: string;
  kind: "charge" | "cap_rejected";
  endpoint: string;
  query: string;
  challengeId: string | null;
  buyerAddress: string;
  amountAtomic: string;
  receiptHash: string | null;
  txHash: string | null;
  explorerTxUrl: string | null;
  reason: string | null;
};

export type TachiBooks = {
  configured: boolean;
  network: string;
  chainId: number;
  rpcUrl: string;
  explorerBase: string;
  tokenAddress: string | null;
  billingAddress: string | null;
  payeeAddress: string | null;
  summary: {
    totalChargesCount: number;
    totalTestTokensAtomic: string;
    capRejectionsCount: number;
    uniqueBuyers: number;
  };
  buyers: { address: string; remainingDailyCapAtomic: string | null }[];
  entries: TachiEventRow[];
};
