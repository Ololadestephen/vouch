export const ENS_NAME = "vouch.eth";

export const HASHSCAN_MAINNET = "https://hashscan.io/mainnet";

export const TESTNET = { agent: "0.0.11726403", answers: "0.0.11726423", ledger: "0.0.11726426", hashScan: "https://hashscan.io/testnet" };
export const MAINNET = { agent: "0.0.10976861", answers: "0.0.10976865", ledger: "0.0.10976867", hashScan: HASHSCAN_MAINNET };

export const HCS14_UAID_TESTNET =
  "uaid:aid:TaZV7vqb16AiQqEeo47UZj4AzgAMVDiBpj4zqgKTbA2MMM17k2bfeN7RkfdKffFhc;uid=vouch;registry=hashgraph-online;proto=a2a;nativeId=vouch";
export const HCS14_UAID_MAINNET =
  "uaid:aid:7npMzDdyJFGzq4uh9bNGKzybSzc7SSEp6SgUZPcoMJSYAYhxRakpErLfBJfDsp1FaD;uid=vouch-mainnet;registry=hashgraph-online;proto=a2a;nativeId=vouch-mainnet";

export const holAgentUrl = (uaid: string): string => `https://hol.org/registry/agent/${encodeURIComponent(uaid)}`;

export const BLOCKY402_BAZAAR_TESTNET = "https://api.testnet.blocky402.com/discovery/resources";
export const BLOCKY402_BAZAAR_MAINNET = "https://api.blocky402.com/discovery/resources";
