import { describe, expect, it } from "vitest";
import {
  HEDERA_TESTNET_CHAIN_ID,
  HEDERA_TESTNET_ERC8004_REGISTRY,
  HEDERA_TESTNET_USDC_EVM,
  decodeEnsip31Preference,
  encodeEnsip25Key,
  encodeEnsip31Preference,
  encodeErc7930Evm,
} from "./erc7930.js";

describe("encodeErc7930Evm", () => {
  it("matches the ENSIP spec vectors", () => {
    expect(encodeErc7930Evm({ chainId: 1n, address: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" })).toBe(
      "0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432",
    );
    expect(encodeErc7930Evm({ chainId: 8453n, address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" })).toBe(
      "0x0001000002210514833589fcd6edb6e08f4c7c32d4f71b54bda02913",
    );
    expect(encodeErc7930Evm({ chainId: 1n })).toBe("0x00010000010100");
    expect(encodeErc7930Evm({ chainId: HEDERA_TESTNET_CHAIN_ID, address: HEDERA_TESTNET_ERC8004_REGISTRY })).toBe(
      "0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e",
    );
    expect(encodeErc7930Evm({ chainId: HEDERA_TESTNET_CHAIN_ID, address: HEDERA_TESTNET_USDC_EVM })).toBe(
      "0x00010000020128140000000000000000000000000000000000068cda",
    );
    expect(encodeErc7930Evm({ chainId: HEDERA_TESTNET_CHAIN_ID })).toBe("0x0001000002012800");
  });

  it("rejects invalid input", () => {
    expect(() => encodeErc7930Evm({ chainId: 0n })).toThrow();
    expect(() => encodeErc7930Evm({ chainId: 1n, address: "0x1234" })).toThrow(/20 bytes/);
  });
});

describe("encodeEnsip25Key", () => {
  it("builds the agent-registration text record key", () => {
    expect(encodeEnsip25Key({ chainId: 296n, registry: HEDERA_TESTNET_ERC8004_REGISTRY, agentId: "42" })).toBe(
      "agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][42]",
    );
  });
});

describe("ENSIP-31 payment preference", () => {
  const entries = [
    { chainId: 296n, address: HEDERA_TESTNET_USDC_EVM },
    { chainId: 296n },
  ];

  it("concatenates entries without delimiters", () => {
    expect(encodeEnsip31Preference(entries)).toBe(
      "0x00010000020128140000000000000000000000000000000000068cda0001000002012800",
    );
  });

  it("round-trips", () => {
    expect(decodeEnsip31Preference(encodeEnsip31Preference(entries))).toEqual([
      { version: 1, chainType: 0, chainId: 296n, address: HEDERA_TESTNET_USDC_EVM },
      { version: 1, chainType: 0, chainId: 296n, address: null },
    ]);
    expect(decodeEnsip31Preference(encodeEnsip31Preference([{ chainId: 8453n }]))[0]?.chainId).toBe(8453n);
  });

  it("rejects malformed data", () => {
    const valid = encodeEnsip31Preference(entries);
    expect(decodeEnsip31Preference("0x")).toEqual([]);
    expect(decodeEnsip31Preference(`${valid}00`)).toEqual([]);
    expect(decodeEnsip31Preference(valid.slice(0, -2) as `0x${string}`)).toEqual([]);
    expect(decodeEnsip31Preference("0x0001000002012801")).toEqual([]);
    expect(decodeEnsip31Preference("0x0002000002012800")).toEqual([]);
    expect(decodeEnsip31Preference("0x000100000200")).toEqual([]);
    expect(decodeEnsip31Preference("0x0001000002012813aabb")).toEqual([]);
    expect(decodeEnsip31Preference("0xzz" as `0x${string}`)).toEqual([]);
  });
});
