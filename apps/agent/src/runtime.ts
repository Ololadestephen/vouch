import type { Client } from "@hiero-ledger/sdk";
import type { Hono } from "hono";
import { createAgentApp } from "./app.js";
import { createHederaClient } from "./chains/hedera/client.js";
import { createHederaAnswersPublisher } from "./chains/hedera/hcs.js";
import { createHederaX402Middleware } from "./chains/hedera/x402.js";
import type { AgentConfig } from "./config.js";
import { createPriceResolver } from "./pricing/resolver.js";
import { createQuorumService } from "./quorum/service.js";
import type { SourceFetcher } from "./quorum/sources.js";
import { createReceiptService } from "./receipts/service.js";
import { createEcdsaSigner } from "./signing/signer.js";
import { ReceiptsStore } from "./storage/receipts-db.js";

export type AgentRuntime = { app: Hono; close(): void };

export function createAgentRuntime(config: AgentConfig, fetchSources?: SourceFetcher): AgentRuntime {
  const { agentAccountId, agentPrivateKey, hcsAnswersTopicId } = config;
  if (!agentAccountId || !agentPrivateKey || !hcsAnswersTopicId) {
    throw new Error(
      "AGENT_ACCOUNT_ID, AGENT_PRIVATE_KEY and HCS_ANSWERS_TOPIC_ID are required. Run `pnpm keygen`, fund the printed EVM addresses, then `pnpm bootstrap:hedera`.",
    );
  }

  const hederaClient: Client = createHederaClient(agentAccountId, agentPrivateKey);
  const store = new ReceiptsStore(config.sqlitePath);
  const quorum = createQuorumService(fetchSources);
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
    resolvePrice: createPriceResolver({ basePriceAtomic: config.priceUsdcAtomic, asset: config.usdcTokenId, quorum }),
  });

  return {
    app: createAgentApp({ config, x402Middleware, quorum, receipts }),
    close: () => {
      store.close();
      hederaClient.close();
    },
  };
}
