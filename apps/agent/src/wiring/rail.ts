import type { BooksService } from "../books/types.js";
import type { HederaNetwork } from "../chains/hedera/client.js";
import type { QuorumService } from "../quorum/service.js";
import type { createReceiptView } from "../receipt-view.js";
import type { HcsMessageFetcher, PriceNotice, ReceiptService } from "../receipts/service.js";
import type { SignalService } from "../signal/service.js";

export type HederaRail = {
  network: HederaNetwork;
  agentAccountId: string;
  hcsAnswersTopicId: string;
  usdcTokenId: string;
  mirrorUrl: string;
  quorum: QuorumService;
  quoteQuorum: QuorumService;
  signal: SignalService;
  receipts: ReceiptService;
  books: BooksService;
  view: ReturnType<typeof createReceiptView>;
  fetchHcsMessage: HcsMessageFetcher;
  priceNotice?: PriceNotice & { sourcePolicy: string; notice: string };
  close(): void;
};

export const NETWORK_HEADER = "X-Vouch-Network";

export const MAINNET_PRICE_NOTICE = {
  sourcePolicy: "mainnet_free_sources_only",
  notice: "Hedera mainnet uses the 4 free sources (oracle7.lien.eth is testnet-only)",
};
