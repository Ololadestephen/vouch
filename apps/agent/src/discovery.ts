import { PRICE_DESCRIPTION, SIGNAL_DESCRIPTION } from "./chains/hedera/x402.js";
import type { AgentConfig } from "./config.js";
import { SUPPORTED_PAIRS } from "./quorum/types.js";
import { SUPPORTED_SIGNAL_ASSETS } from "./signal/types.js";

const UCP_VERSION = "2026-08-25";

export function buildDirectories(config: AgentConfig) {
  const base = config.publicBaseUrl;
  return [
    {
      name: "Blocky402 Bazaar",
      url: `${config.blocky402Url}/discovery/resources`,
      resources: [`${base}/v1/price`, `${base}/v1/signal`],
    },
    ...(config.holUaid
      ? [
          {
            name: "Hashgraph Online Registry Broker",
            uaid: config.holUaid,
            url: `https://hol.org/registry/agent/${encodeURIComponent(config.holUaid)}`,
          },
        ]
      : []),
    ...(config.agentBazaarAgentId
      ? [{ name: "AgentBazaar", agentId: config.agentBazaarAgentId, url: "https://agentbazaar.app/" }]
      : []),
  ];
}

export function buildAgentCard(config: AgentConfig, basePriceAtomic: string) {
  const base = config.publicBaseUrl;
  return {
    name: "Vouch",
    description:
      "An AI agent on Hedera that sells checked market data and news signals to other agents over x402 and keeps public books.",
    url: base,
    version: "0.4.0",
    capabilities: { streaming: false, pushNotifications: false },
    defaultInputModes: ["application/json"],
    defaultOutputModes: ["application/json"],
    skills: [
      {
        id: "price",
        name: "Verified price feed",
        description: PRICE_DESCRIPTION,
        tags: ["market-data", "price", "hedera", "x402"],
        endpoint: `${base}/v1/price`,
        pairs: SUPPORTED_PAIRS,
      },
      {
        id: "signal",
        name: "Verified news sentiment signal",
        description: SIGNAL_DESCRIPTION,
        tags: ["market-data", "news", "sentiment", "hedera", "x402"],
        endpoint: `${base}/v1/signal`,
        assets: SUPPORTED_SIGNAL_ASSETS,
      },
      {
        id: "receipt",
        name: "Answer receipts",
        description: "Free lookup and verification of past answers: signature, payload hash and HCS message.",
        tags: ["provenance", "hcs"],
        endpoint: `${base}/v1/receipt/{id}`,
      },
      {
        id: "books",
        name: "Public books",
        description: "Live revenue, costs, margin per sale and pricing rule, with HashScan and HCS proofs.",
        tags: ["ledger", "transparency"],
        endpoint: `${base}/v1/books`,
      },
    ],
    x402: {
      version: 2,
      scheme: "exact",
      network: config.network,
      asset: config.usdcTokenId,
      payTo: config.agentAccountId ?? null,
      basePriceAtomic,
      facilitator: config.blocky402Url,
    },
    directories: buildDirectories(config),
    hcs14Uaid: config.holUaid ?? null,
    hedera: {
      network: config.network,
      accountId: config.agentAccountId ?? null,
      hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
      hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
    },
  };
}

export function buildUcpManifest(config: AgentConfig) {
  const base = config.publicBaseUrl;
  return {
    ucp: {
      version: UCP_VERSION,
      services: {
        "dev.vouch.market_data": [
          { version: UCP_VERSION, transport: "rest", endpoint: `${base}/v1/price` },
          { version: UCP_VERSION, transport: "a2a", endpoint: `${base}/.well-known/agent.json` },
        ],
      },
      capabilities: {
        "dev.vouch.market_data.price": [{ version: UCP_VERSION, pairs: SUPPORTED_PAIRS }],
        "dev.vouch.market_data.signal": [
          { version: UCP_VERSION, endpoint: `${base}/v1/signal`, assets: SUPPORTED_SIGNAL_ASSETS },
        ],
        "dev.vouch.market_data.receipt": [
          { version: UCP_VERSION, endpoint: `${base}/v1/receipt/{id}` },
          { version: UCP_VERSION, endpoint: `${base}/v1/receipts` },
        ],
        "dev.vouch.market_data.books": [{ version: UCP_VERSION, endpoint: `${base}/v1/books` }],
      },
      payment_handlers: {
        "dev.x402.hedera": [
          {
            id: "x402-hedera",
            version: "2",
            config: {
              scheme: "exact",
              network: config.network,
              asset: config.usdcTokenId,
              pay_to: config.agentAccountId ?? null,
              facilitator: config.blocky402Url,
            },
          },
        ],
      },
    },
  };
}
