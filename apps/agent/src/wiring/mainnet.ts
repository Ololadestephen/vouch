import type { AgentConfig } from "../config.js";
import { createHederaClient, fetchTopicMessage } from "../chains/hedera/client.js";
import { createHederaAnswersPublisher } from "../chains/hedera/hcs.js";
import type { QuorumService } from "../quorum/service.js";
import { createReceiptView } from "../receipt-view.js";
import { createReceiptService } from "../receipts/service.js";
import { createEcdsaSigner } from "../signing/signer.js";
import { ReceiptsStore } from "../storage/receipts-db.js";
import { openSqlite } from "../storage/sqlite.js";
import { createNetworkBooks } from "./hedera-books.js";
import { MAINNET_PRICE_NOTICE, type HederaRail } from "./rail.js";
import { createSignalWiring } from "./signal.js";

export function isMainnetConfigured(config: AgentConfig): boolean {
  return Boolean(
    config.mainnetAgentAccountId &&
      config.mainnetAgentPrivateKey &&
      config.mainnetHcsAnswersTopicId &&
      config.mainnetHcsLedgerTopicId,
  );
}

export function createMainnetRail(config: AgentConfig, freeQuorum: QuorumService): HederaRail | undefined {
  const {
    mainnetAgentAccountId: agentAccountId,
    mainnetAgentPrivateKey: agentPrivateKey,
    mainnetHcsAnswersTopicId: answersTopicId,
    mainnetHcsLedgerTopicId: ledgerTopicId,
  } = config;
  if (!agentAccountId || !agentPrivateKey || !answersTopicId || !ledgerTopicId) return undefined;

  const network = "hedera:mainnet" as const;
  const hederaClient = createHederaClient(agentAccountId, agentPrivateKey, network);
  const db = openSqlite(config.mainnetSqlitePath);
  const store = new ReceiptsStore(db);
  const { books, batcher } = createNetworkBooks({
    network,
    mirrorUrl: config.mainnetMirrorUrl,
    usdcTokenId: config.mainnetUsdcTokenId,
    builderAccounts: config.mainnetBuilderAccounts,
    priceUsdcAtomic: config.priceUsdcAtomic,
    seed: { txId: config.mainnetSeedTxId, amountHbar: config.mainnetSeedAmountHbar, timestamp: config.mainnetSeedTimestamp },
    hederaClient,
    db,
    receipts: store,
    agentAccountId,
    hcsLedgerTopicId: ledgerTopicId,
  });
  const receipts = createReceiptService({
    store,
    signer: createEcdsaSigner(agentPrivateKey),
    publisher: createHederaAnswersPublisher(hederaClient, answersTopicId, network),
    chain: network,
    agentAccountId,
  });
  books.startPricingLoop();
  batcher.start();

  return {
    network,
    agentAccountId,
    hcsAnswersTopicId: answersTopicId,
    usdcTokenId: config.mainnetUsdcTokenId,
    mirrorUrl: config.mainnetMirrorUrl,
    quorum: freeQuorum,
    quoteQuorum: freeQuorum,
    signal: createSignalWiring(config, books),
    receipts,
    books,
    view: createReceiptView({ mirrorUrl: config.mainnetMirrorUrl, publicBaseUrl: config.publicBaseUrl }, network),
    fetchHcsMessage: (topicId, sequence) => fetchTopicMessage(config.mainnetMirrorUrl, topicId, sequence),
    priceNotice: MAINNET_PRICE_NOTICE,
    close: () => {
      books.stopPricingLoop();
      batcher.stop();
      db.close();
      hederaClient.close();
    },
  };
}
