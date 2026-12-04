import type { Hex } from "viem";
import { hashScanAccountUrl, hashScanTxUrl } from "../chains/hedera/client.js";
import type { AgentConfig } from "../config.js";
import { buildDirectories, buildMainnetInfo } from "../discovery.js";
import { type ResolvedEnsIdentity, resolveVouchEnsIdentity } from "./ens.js";
import {
  HEDERA_TESTNET_CHAIN_ID,
  HEDERA_TESTNET_ERC8004_CONTRACT_ID,
  HEDERA_TESTNET_ERC8004_REGISTRY,
} from "./erc7930.js";

const CACHE_MS = 60_000;

export type EnsResolver = (config: AgentConfig) => Promise<ResolvedEnsIdentity | null>;

export const resolveEnsFromConfig: EnsResolver = async (config) =>
  config.ensName
    ? resolveVouchEnsIdentity({
        rpcUrl: config.sepoliaRpcUrl,
        ensName: config.ensName,
        erc8004AgentId: config.erc8004AgentId,
        agentEvmAddress: config.agentEvmAddress as Hex | undefined,
      })
    : null;

function serializeEns(ens: ResolvedEnsIdentity | null) {
  return ens && { ...ens, ensip31Decoded: ens.ensip31Decoded.map((entry) => ({ ...entry, chainId: entry.chainId.toString() })) };
}

export function createIdentityService(config: AgentConfig, resolveEns: EnsResolver = resolveEnsFromConfig, now: () => number = Date.now) {
  let cached: { expiresAt: number; ens: Promise<ResolvedEnsIdentity | null> } | undefined;

  function ens(): Promise<ResolvedEnsIdentity | null> {
    if (cached && cached.expiresAt > now()) return cached.ens;
    const lookup = resolveEns(config);
    cached = { expiresAt: now() + CACHE_MS, ens: lookup };
    lookup.catch(() => {
      cached = undefined;
    });
    return lookup;
  }

  return {
    async get() {
      const registerTx = config.erc8004RegisterTx;
      return {
        hedera: {
          network: config.network,
          accountId: config.agentAccountId ?? null,
          evmAddress: config.agentEvmAddress ?? null,
          hashScanAccountUrl: config.agentAccountId ? hashScanAccountUrl(config.agentAccountId) : null,
          hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
          hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
        },
        erc8004: {
          agentId: config.erc8004AgentId ?? null,
          agentRegistry: `eip155:${HEDERA_TESTNET_CHAIN_ID}:${HEDERA_TESTNET_ERC8004_REGISTRY}`,
          contractId: HEDERA_TESTNET_ERC8004_CONTRACT_ID,
          registrationUrl: `${config.publicBaseUrl}/.well-known/erc8004.json`,
          registerTxHash: registerTx ?? null,
          hashScanTxUrl: registerTx ? hashScanTxUrl(registerTx) : null,
        },
        hcs14: {
          uaid: config.holUaid ?? null,
          registryUrl: config.holUaid ? `https://hol.org/registry/agent/${encodeURIComponent(config.holUaid)}` : null,
        },
        ens: serializeEns(await ens()),
        mainnet: buildMainnetInfo(config),
        directories: buildDirectories(config),
      };
    },
  };
}
