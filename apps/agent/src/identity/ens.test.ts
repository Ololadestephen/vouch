import { decodeFunctionData } from "viem";
import { describe, expect, it } from "vitest";
import {
  AGENT_DELEGATED_ROLES,
  OWNER_ALL_RESOLVER_ROLES,
  PERMISSIONED_RESOLVER_ABI,
  ROLE_CAN_NAME,
  ROLE_LINK,
  ROLE_SET_ADDRESS,
  ROLE_SET_DATA,
  ROLE_SET_TEXT,
  ROLE_UPGRADE,
  buildVouchEnsRecords,
  dnsEncodeName,
} from "./ens.js";
import { HEDERA_TESTNET_USDC_EVM, PAYMENT_PREFERENCE_DATA_KEY, decodeEnsip31Preference } from "./erc7930.js";

const AGENT = "0x17a3bed8ba42065714abd54634c8682b59e35a45" as const;
const records = buildVouchEnsRecords({
  ensName: "vouch.eth",
  publicBaseUrl: "https://usevouch.fly.dev",
  erc8004AgentId: "248",
  agentAccountId: "0.0.11726403",
  agentEvmAddress: AGENT,
  mainnetAgentAccountId: "0.0.10976861",
  holUaid: "uaid:aid:test",
});

describe("EAC role bitmasks", () => {
  it("matches the documented values", () => {
    expect(ROLE_SET_ADDRESS).toBe(1n);
    expect(ROLE_SET_TEXT).toBe(0x10n);
    expect(ROLE_SET_DATA).toBe(0x1000000n);
    expect(ROLE_LINK).toBe(1n << 28n);
    expect(ROLE_CAN_NAME).toBe(1n << 120n);
    expect(ROLE_UPGRADE).toBe(1n << 124n);
    expect(AGENT_DELEGATED_ROLES).toBe(0x1000010n);
  });

  it("gives the owner every role and its admin counterpart", () => {
    expect(OWNER_ALL_RESOLVER_ROLES & AGENT_DELEGATED_ROLES).toBe(AGENT_DELEGATED_ROLES);
    expect(OWNER_ALL_RESOLVER_ROLES & (AGENT_DELEGATED_ROLES << 128n)).toBe(AGENT_DELEGATED_ROLES << 128n);
  });
});

describe("buildVouchEnsRecords", () => {
  it("builds the ENSIP-25 and ENSIP-26 text records", () => {
    expect(records.ensip25Key).toBe("agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][248]");
    expect(records.textRecords[records.ensip25Key]).toBe("1");
    expect(records.textRecords["agent-endpoint[a2a]"]).toBe("https://usevouch.fly.dev/.well-known/agent.json");
    expect(records.textRecords["agent-endpoint[ucp]"]).toBe("https://usevouch.fly.dev/.well-known/ucp");
    expect(records.textRecords["agent-endpoint[web]"]).toBe("https://usevouch.fly.dev");
    const context = records.textRecords["agent-context"] ?? "";
    expect(context).toContain("0.0.11726403");
    expect(context).toContain("#248");
    expect(context).toContain("uaid:aid:test");
    expect(context).toContain("0.0.429274");
    expect(context).toContain("0.0.456858");
    expect(context).toContain("- Hedera mainnet account: 0.0.10976861");
    expect(context).toContain("- MCP: vouch-mcp (npm @ololadestephen/vouch-client)");
    expect(context).not.toContain("@vouch/client");
  });

  it("uses a custom web URL when given", () => {
    const withWeb = buildVouchEnsRecords({
      ensName: "vouch.eth",
      publicBaseUrl: "https://a.test",
      erc8004AgentId: "1",
      agentAccountId: "0.0.1",
      agentEvmAddress: AGENT,
      webUrl: "https://web.test",
    });
    expect(withWeb.textRecords["agent-endpoint[web]"]).toBe("https://web.test");
    expect(withWeb.textRecords["agent-context"]).not.toContain("HCS-14");
  });

  it("encodes the payment preference as Hedera testnet USDC, testnet HBAR, then mainnet USDC", () => {
    expect(decodeEnsip31Preference(records.ensip31DataHex)).toEqual([
      { version: 1, chainType: 0, chainId: 296n, address: HEDERA_TESTNET_USDC_EVM },
      { version: 1, chainType: 0, chainId: 296n, address: null },
      { version: 1, chainType: 0, chainId: 295n, address: "0x000000000000000000000000000000000006f89a" },
    ]);
  });

  it("exposes one resolver call per record key", () => {
    expect(Object.keys(records.recordCalls)).toContain("agent-context");
    expect(Object.keys(records.recordCalls)).toContain(PAYMENT_PREFERENCE_DATA_KEY);
    const decoded = decodeFunctionData({ abi: PERMISSIONED_RESOLVER_ABI, data: records.recordCalls["agent-context"] as `0x${string}` });
    expect(decoded.functionName).toBe("setText");
  });

  it("DNS-encodes the name", () => {
    expect(records.dnsNameHex).toBe("0x05766f75636803657468" + "00");
    expect(dnsEncodeName("Vouch.ETH")).toBe(records.dnsNameHex);
  });

  it("prepares address, text and data resolver calls", () => {
    const decoded = records.resolverCalls.map((data) => decodeFunctionData({ abi: PERMISSIONED_RESOLVER_ABI, data }));
    expect(decoded.map((call) => call.functionName)).toEqual([
      "setAddress",
      "setText",
      "setText",
      "setText",
      "setText",
      "setText",
      "setData",
    ]);
    expect(decoded[0]?.args).toEqual([records.dnsNameHex, 60n, AGENT]);
    expect(decoded[6]?.args).toEqual([records.dnsNameHex, PAYMENT_PREFERENCE_DATA_KEY, records.ensip31DataHex]);
  });
});
