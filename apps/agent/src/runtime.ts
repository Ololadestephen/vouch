import { createAgentApp } from "./app.js";
import { createHederaClient } from "./chains/hedera/client.js";
import { createHederaAnswersPublisher } from "./chains/hedera/hcs.js";
import { createHederaX402Middleware } from "./chains/hedera/x402.js";
import type { AgentConfig } from "./config.js";
import { createPriceResolver } from "./pricing/resolver.js";
import { createQuorumService } from "./quorum/service.js";
import { type SourceFetcher, createPriceSourceFetcher, fetchPriceSources } from "./quorum/sources.js";
import { createReceiptService } from "./receipts/service.js";
import { createEcdsaSigner } from "./signing/signer.js";
import { ReceiptsStore } from "./storage/receipts-db.js";
import { openSqlite } from "./storage/sqlite.js";
import { type HederaBooks, createHederaBooks } from "./wiring/hedera-books.js";
import { createSignalWiring } from "./wiring/signal.js";

export type AgentRuntime = { app: ReturnType<typeof createAgentApp>; books: HederaBooks["books"]; close(): void };

export function createAgentRuntime(config: AgentConfig, fetchSources?: SourceFetcher): AgentRuntime {
  const { agentAccountId, agentPrivateKey, hcsAnswersTopicId, hcsLedgerTopicId } = config;
  if (!agentAccountId || !agentPrivateKey || !hcsAnswersTopicId || !hcsLedgerTopicId) {
    throw new Error(
      "AGENT_ACCOUNT_ID, AGENT_PRIVATE_KEY, HCS_ANSWERS_TOPIC_ID and HCS_LEDGER_TOPIC_ID are required. Run `pnpm keygen`, fund the printed EVM addresses, then `pnpm bootstrap:hedera`.",
    );
  }

  const hederaClient = createHederaClient(agentAccountId, agentPrivateKey);
  const db = openSqlite(config.sqlitePath);
  const store = new ReceiptsStore(db);
  const { books, batcher, paidSource } = createHederaBooks({
    config,
    hederaClient,
    db,
    receipts: store,
    agentAccountId,
    agentPrivateKey,
    hcsLedgerTopicId,
  });
  const quorum = createQuorumService(fetchSources ?? createPriceSourceFetcher(paidSource));
  const quoteQuorum = createQuorumService(fetchSources ?? fetchPriceSources);
  const receipts = createReceiptService({
    store,
    signer: createEcdsaSigner(agentPrivateKey),
    publisher: createHederaAnswersPublisher(hederaClient, hcsAnswersTopicId),
    chain: config.network,
    agentAccountId,
  });

  const x402Middleware = createHederaX402Middleware({
    blocky402Url: config.blocky402Url,
    agentAccountId,
    usdcTokenId: config.usdcTokenId,
    priceUsdcAtomic: config.priceUsdcAtomic,
    network: config.network,
    publicBaseUrl: config.publicBaseUrl,
    resolveSignalPrice: async () => ({ amount: books.getCurrentBasePriceAtomic(), asset: config.usdcTokenId }),
    resolvePrice: createPriceResolver({
      getBasePriceAtomic: () => books.getCurrentBasePriceAtomic(),
      asset: config.usdcTokenId,
      quoteQuorum,
    }),
  });

  books.startPricingLoop();
  batcher.start();

  return {
    app: createAgentApp({ config, x402Middleware, quorum, quoteQuorum, signal: createSignalWiring(config, books), receipts, books }),
    books,
    close: () => {
      books.stopPricingLoop();
      batcher.stop();
      db.close();
      hederaClient.close();
    },
  };
}
