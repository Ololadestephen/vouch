import { PRICE_DESCRIPTION, SIGNAL_DESCRIPTION } from "./chains/hedera/x402.js";
import type { AgentConfig } from "./config.js";
import { SUPPORTED_PAIRS } from "./quorum/types.js";
import { HEDERA_TESTNET_CHAIN_ID, HEDERA_TESTNET_ERC8004_REGISTRY } from "./identity/erc7930.js";
import { SUPPORTED_SIGNAL_ASSETS } from "./signal/types.js";

const UCP_VERSION = "2026-08-25";

export const MAINNET_ERC8004_NOTE =
  "No canonical ERC-8004 IdentityRegistry is deployed on Hedera mainnet (chain 295) yet; active registration is #248 on Hedera testnet (chain 296).";

export function buildMainnetInfo(config: AgentConfig) {
  if (!config.mainnetAgentAccountId) return null;
  return {
    network: "hedera:mainnet",
    agentAccountId: config.mainnetAgentAccountId,
    usdcTokenId: config.mainnetUsdcTokenId,
    hcsAnswersTopicId: config.mainnetHcsAnswersTopicId ?? null,
    hcsLedgerTopicId: config.mainnetHcsLedgerTopicId ?? null,
    facilitator: config.mainnetBlocky402Url,
    mirrorUrl: config.mainnetMirrorUrl,
    priceSources: "4 free sources (oracle7.lien.eth is testnet-only)",
    booksUrl: `${config.publicBaseUrl}/v1/books?network=mainnet`,
  };
}

export function buildErc8004Registration(config: AgentConfig) {
  const base = config.publicBaseUrl;
  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: "Vouch",
    description:
      "An AI agent on Hedera that sells checked market data and news signals to other agents over x402 and keeps public books.",
    active: true,
    x402Support: true,
    services: [
      { name: "A2A", endpoint: `${base}/.well-known/agent.json` },
      { name: "UCP", endpoint: `${base}/.well-known/ucp` },
      { name: "web", endpoint: base },
      { name: "x402", endpoint: `${base}/v1/price` },
    ],
    registrations: config.erc8004AgentId
      ? [
          {
            agentId: Number(config.erc8004AgentId),
            agentRegistry: `eip155:${HEDERA_TESTNET_CHAIN_ID}:${HEDERA_TESTNET_ERC8004_REGISTRY}`,
          },
        ]
      : [],
    ensName: config.ensName,
    hederaAccountId: config.agentAccountId,
    hcs14Uaid: config.holUaid,
    supportedTrust: ["reputation"],
    mainnet: buildMainnetInfo(config),
    note: MAINNET_ERC8004_NOTE,
  };
}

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
    mainnet: buildMainnetInfo(config),
    erc8004Note: MAINNET_ERC8004_NOTE,
    directories: buildDirectories(config),
    hcs14Uaid: config.holUaid ?? null,
    erc8004AgentId: config.erc8004AgentId ?? null,
    ensName: config.ensName ?? null,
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
    mainnet: buildMainnetInfo(config),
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
