import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.js";

describe("parseConfig", () => {
  it("applies testnet defaults from an empty environment", () => {
    const config = parseConfig({});
    expect(config).toMatchObject({
      port: 4021,
      network: "hedera:testnet",
      blocky402Url: "https://api.testnet.blocky402.com",
      mirrorUrl: "https://testnet.mirrornode.hedera.com",
      usdcTokenId: "0.0.429274",
      priceUsdcAtomic: "5000",
      oracle7Url: "https://oracle7-production.up.railway.app",
      typesafeApiUrl: "https://api.typesafe.ai",
      typesafeModel: "jev-latest",
      nearaiApiUrl: "https://cloud-api.near.ai/v1",
      nearaiModelA: "Qwen/Qwen3.8-27B",
      nearaiModelB: "z-ai/glm-5.3-flash",
      sepoliaRpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
      hederaJsonRpcUrl: "https://testnet.hashio.io/api",
      tachiRpcUrl: "https://rpc-signet.tachibtc.com",
      builderAccounts: [],
    });
    expect(config.agentAccountId).toBeUndefined();
    expect(config.typesafeApiKey).toBeUndefined();
    expect(config.nearaiApiKey).toBeUndefined();
  });

  it("applies mainnet defaults and parses mainnet builder accounts without touching testnet", () => {
    const config = parseConfig({ MAINNET_BUILDER_ACCOUNTS: "0.0.10976861, 0.0.10976863", MAINNET_SEED_AMOUNT_HBAR: "13" });
    expect(config).toMatchObject({
      network: "hedera:testnet",
      mainnetMirrorUrl: "https://mainnet.mirrornode.hedera.com",
      mainnetBlocky402Url: "https://api.blocky402.com",
      mainnetUsdcTokenId: "0.0.456858",
      mainnetBuilderAccounts: ["0.0.10976861", "0.0.10976863"],
      mainnetSeedAmountHbar: 13,
    });
    expect(config.mainnetSqlitePath).toMatch(/data\/vouch-mainnet\.sqlite$/);
    expect(config.mainnetAgentAccountId).toBeUndefined();
  });

  it("treats empty values as unset and parses builder accounts", () => {
    const config = parseConfig({
      AGENT_ACCOUNT_ID: "",
      BUILDER_ACCOUNTS: "0.0.1, 0.0.2",
      PORT: "5000",
    });
    expect(config.agentAccountId).toBeUndefined();
    expect(config.builderAccounts).toEqual(["0.0.1", "0.0.2"]);
    expect(config.port).toBe(5000);
  });

  it("rejects malformed values", () => {
    expect(() => parseConfig({ AGENT_ACCOUNT_ID: "abc" })).toThrow(/AGENT_ACCOUNT_ID/);
    expect(() => parseConfig({ PRICE_USDC_ATOMIC: "0" })).toThrow(/PRICE_USDC_ATOMIC/);
    expect(() => parseConfig({ HEDERA_NETWORK: "hedera:mainnet" })).toThrow(/HEDERA_NETWORK/);
  });
});
