export type Health = {
  status: string;
  milestone: string;
  network: string;
  supportedPairs: string[];
  supportedSignalAssets: string[];
  signalConfigured: { jev: boolean; nearai: boolean };
  currentBasePriceAtomic: string;
  paidInputsPaused: boolean;
  agentAccountId: string | null;
  hcsAnswersTopicId: string | null;
  hcsLedgerTopicId: string | null;
  ensName: string | null;
  erc8004AgentId: string | null;
  hcs14Uaid: string | null;
};

export type PaymentPreferenceEntry = { version: number; chainType: number; chainId: string; address: string | null };

export type EnsIdentity = {
  ensName: string;
  resolved: boolean;
  resolverAddress: string | null;
  ethAddress: string | null;
  ensip25Key: string | null;
  ensip25Verified: boolean;
  textRecords: Record<string, string | null>;
  ensip31Raw: string | null;
  ensip31Decoded: PaymentPreferenceEntry[];
  eacDelegatedToAgent: boolean | null;
  explorerUrl: string;
  appUrl: string;
};

export type Directory = { name: string; url: string; resources?: string[]; uaid?: string; agentId?: string };

export type MainnetInfo = {
  network: string;
  agentAccountId: string;
  usdcTokenId: string;
  hcsAnswersTopicId: string | null;
  hcsLedgerTopicId: string | null;
  facilitator: string;
  mirrorUrl: string;
  priceSources: string;
  booksUrl: string;
};

export type Identity = {
  mainnet: MainnetInfo | null;
  hedera: {
    network: string;
    accountId: string | null;
    evmAddress: string | null;
    hashScanAccountUrl: string | null;
    hcsAnswersTopicId: string | null;
    hcsLedgerTopicId: string | null;
  };
  erc8004: {
    agentId: string | null;
    agentRegistry: string;
    contractId: string;
    registrationUrl: string;
    registerTxHash: string | null;
    hashScanTxUrl: string | null;
  };
  hcs14: { uaid: string | null; registryUrl: string | null };
  ens: EnsIdentity | null;
  directories: Directory[];
};
