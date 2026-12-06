import type { Hex } from "viem";

export const HEDERA_TESTNET_CHAIN_ID = 296n;
export const HEDERA_TESTNET_ERC8004_REGISTRY = "0x8004A818BFB912233c491871b3d84c89A494BD9e" as const;
export const HEDERA_TESTNET_ERC8004_CONTRACT_ID = "0.0.7919997" as const;
export const HEDERA_TESTNET_USDC_EVM = "0x0000000000000000000000000000000000068cda" as const;
export const HEDERA_MAINNET_CHAIN_ID = 295n;
export const HEDERA_MAINNET_USDC_EVM = `0x${(456858).toString(16).padStart(40, "0")}` as const;
export const PAYMENT_PREFERENCE_DATA_KEY = "payment-preference" as const;

const VERSION = 1;
const CHAIN_TYPE_EVM = 0;
const ADDRESS_BYTES = 20;
const HEX_PER_BYTE = 2;

export type Erc7930Input = { chainId: bigint; address?: Hex };

export type DecodedErc7930 = { version: number; chainType: number; chainId: bigint; address: Hex | null };

const hex = (value: number | bigint, bytes: number): string => value.toString(16).padStart(bytes * HEX_PER_BYTE, "0");

function minimalChainRef(chainId: bigint): string {
  const raw = chainId.toString(16);
  return raw.length % HEX_PER_BYTE === 0 ? raw : `0${raw}`;
}

function encodeBody(input: Erc7930Input): string {
  if (input.chainId < 1n) throw new Error("chainId must be positive");
  const chainRef = minimalChainRef(input.chainId);
  const address = input.address === undefined ? "" : input.address.slice(2).toLowerCase();
  if (address.length !== 0 && address.length !== ADDRESS_BYTES * HEX_PER_BYTE) {
    throw new Error("address must be 20 bytes");
  }
  return [
    hex(VERSION, 2),
    hex(CHAIN_TYPE_EVM, 2),
    hex(chainRef.length / HEX_PER_BYTE, 1),
    chainRef,
    hex(address.length / HEX_PER_BYTE, 1),
    address,
  ].join("");
}

export function encodeErc7930Evm(input: Erc7930Input): Hex {
  return `0x${encodeBody(input)}`;
}

export function encodeEnsip25Key(input: { chainId: bigint; registry: Hex; agentId: string }): string {
  return `agent-registration[${encodeErc7930Evm({ chainId: input.chainId, address: input.registry })}][${input.agentId}]`;
}

export function encodeEnsip31Preference(entries: Erc7930Input[]): Hex {
  return `0x${entries.map(encodeBody).join("")}`;
}

export function decodeEnsip31Preference(data: Hex): DecodedErc7930[] {
  const body = data.slice(2);
  if (body.length === 0 || body.length % HEX_PER_BYTE !== 0 || !/^[0-9a-fA-F]+$/.test(body)) return [];
  const bytes = Array.from(body.matchAll(/../g), (pair) => Number.parseInt(pair[0], 16));
  const entries: DecodedErc7930[] = [];
  let offset = 0;
  const take = (count: number): number[] | null => {
    if (offset + count > bytes.length) return null;
    const slice = bytes.slice(offset, offset + count);
    offset += count;
    return slice;
  };
  const toHex = (chunk: number[]): string => chunk.map((byte) => hex(byte, 1)).join("");

  while (offset < bytes.length) {
    const header = take(5);
    const chainRef = header ? take(header[4] ?? 0) : null;
    const addrLen = chainRef ? take(1) : null;
    const address = addrLen ? take(addrLen[0] ?? 0) : null;
    if (!header || !chainRef || !addrLen || !address) return [];
    const version = ((header[0] ?? 0) << 8) | (header[1] ?? 0);
    const chainType = ((header[2] ?? 0) << 8) | (header[3] ?? 0);
    const validAddress = address.length === 0 || address.length === ADDRESS_BYTES;
    if (version !== VERSION || chainRef.length === 0 || !validAddress) return [];
    entries.push({
      version,
      chainType,
      chainId: BigInt(`0x${toHex(chainRef)}`),
      address: address.length === 0 ? null : (`0x${toHex(address)}` as Hex),
    });
  }
  return entries;
}
