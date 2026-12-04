import { describe, expect, it } from "vitest";
import { build, get, paid } from "../../test-support/app-fixture.js";
import { createEcdsaSigner } from "../../signing/signer.js";
import { openSqlite } from "../../storage/sqlite.js";
import { TachiStore } from "../../storage/tachi-db.js";
import { type TachiRouteDeps, type TachiConfigView } from "./middleware.js";
import { type VerifiedPayment, verifyCallPaidOnTachi } from "./client.js";
import { BILLING_ABI } from "./abi.js";
import { type Hex, encodeAbiParameters, encodeEventTopics } from "viem";

const BILLING = "0xbb11111111111111111111111111111111111111";
const TOKEN = "0xaa22222222222222222222222222222222222222";
const BUYER = "0x5342bac243a830a71c08f91add4a1f3450b09246";
const CONFIGURED: TachiConfigView = {
  tachiRpcUrl: "https://rpc-signet.tachibtc.com",
  tachiBillingAddress: BILLING,
  tachiTokenAddress: TOKEN,
  tachiAgentEvmAddress: "0x4c00b298259d6dbe327e9d5f4c7cb29ca8bb3035",
};

function tachiDeps(overrides: Partial<TachiRouteDeps> = {}): TachiRouteDeps {
  let counter = 0;
  return {
    config: CONFIGURED,
    store: new TachiStore(openSqlite(":memory:")),
    signer: createEcdsaSigner("22".repeat(32)),
    newChallengeId: () => `0x${String(++counter).padStart(64, "0")}`,
    verifyPayment: async (input): Promise<VerifiedPayment> => ({
      buyer: BUYER,
      amount: input.minAmountAtomic,
      receiptHash: `0x${"ab".repeat(32)}`,
      daySpent: input.minAmountAtomic,
      dailyCap: 10_000n,
    }),
    ...overrides,
  };
}

const payHeaders = (tx = "0xtx1", challenge = `0x${"1".padStart(64, "0")}`) => ({
  "X-Tachi-Payment-Tx": tx,
  "X-Tachi-Challenge-Id": challenge,
});

const call = (app: ReturnType<typeof build>["app"], path: string, headers: Record<string, string> = {}) =>
  app.request(path, { headers });

describe("Tachi 402 challenge", () => {
  it("returns a Tachi challenge with the adaptive price and no side effects", async () => {
    const tachi = tachiDeps();
    const { app } = build({ tachi, middleware: paid });
    const response = await call(app, "/v1/risk?asset=BTC");
    const body = await response.json();
    expect(response.status).toBe(402);
    expect(body).toMatchObject({
      x402Version: 2,
      scheme: "tachi-billing",
      network: "tachi:signet",
      chainId: 1413695561,
      billingContract: BILLING,
      tokenContract: TOKEN,
      payee: CONFIGURED.tachiAgentEvmAddress,
      amountAtomic: "5000",
    });
    expect(body.challengeId).toMatch(/^0x[0-9a-f]{64}$/);
    const header = JSON.parse(Buffer.from(response.headers.get("X-Tachi-Payment-Required") ?? "", "base64").toString());
    expect(header.challengeId).toBe(body.challengeId);
    expect(tachi.store.list()).toEqual([]);
  });

  it("returns 503 when the billing contract is not deployed", async () => {
    const tachi = tachiDeps({ config: { ...CONFIGURED, tachiBillingAddress: undefined, tachiTokenAddress: undefined } });
    const { app } = build({ tachi });
    const response = await call(app, "/v1/risk?asset=BTC");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Tachi Signet billing contract not deployed yet" });
  });
});

describe("GET /v1/risk", () => {
  it("rejects unsupported assets before asking for payment", async () => {
    const { app } = build({ tachi: tachiDeps() });
    for (const asset of ["ETH", "HBAR", "btc"]) {
      expect((await call(app, `/v1/risk?asset=${asset}`)).status).toBe(400);
    }
  });

  it("sells a signed BTC risk answer after a verified Tachi payment and records it only in tachi_events", async () => {
    const tachi = tachiDeps();
    const { app, books } = build({ tachi });
    const response = await call(app, "/v1/risk?asset=BTC", payHeaders());
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      endpoint: "/v1/risk",
      chain: "tachi:signet",
      asset: "BTC",
      pair: "BTC-USD",
      riskLevel: "low",
      status: "AGREED",
      tachiPayment: { txHash: "0xtx1", buyer: BUYER, amountAtomic: "5000" },
    });
    expect(body.tachiPayment.explorerTxUrl).toBe("https://signet.tachibtcscan.com/tx/tx1");
    expect(body.payloadHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(body.signerAddress).toBe(tachi.signer.address);
    expect(response.headers.get("X-Tachi-Verified-Buyer")).toBe(BUYER);
    expect(tachi.store.summary()).toMatchObject({ totalChargesCount: 1, totalTestTokensAtomic: "5000", uniqueBuyers: 1 });
    const hedera = await books.getBooks();
    expect(hedera.entries).toEqual([]);
    expect(hedera.summary.paidCallsTotal).toBe(0);
  });

  it("rejects a replayed transaction or challenge with a fresh 402", async () => {
    const { app } = build({ tachi: tachiDeps() });
    expect((await call(app, "/v1/risk?asset=BTC", payHeaders("0xtx1", "0xc1"))).status).toBe(200);
    const sameTx = await call(app, "/v1/risk?asset=BTC", payHeaders("0xtx1", "0xc2"));
    expect(sameTx.status).toBe(402);
    expect((await sameTx.json()).error).toMatch(/already used/);
    expect((await call(app, "/v1/risk?asset=BTC", payHeaders("0xtx2", "0xc1"))).status).toBe(402);
  });

  it("rejects payments the chain verifier refuses", async () => {
    const tachi = tachiDeps({
      verifyPayment: async () => {
        throw new Error("no matching CallPaid event for this challenge");
      },
    });
    const { app } = build({ tachi });
    const response = await call(app, "/v1/risk?asset=BTC", payHeaders());
    expect(response.status).toBe(402);
    expect((await response.json()).error).toMatch(/CallPaid/);
    expect(tachi.store.list()).toEqual([]);
  });
});

describe("GET /v1/price on Tachi", () => {
  it("rejects HBAR-USDC and unknown chains", async () => {
    const { app } = build({ tachi: tachiDeps() });
    expect((await call(app, "/v1/price?pair=HBAR-USDC&chain=tachi")).status).toBe(400);
    expect((await call(app, "/v1/price?pair=BTC-USD&chain=solana")).status).toBe(400);
  });

  it("sells a signed BTC-USD quorum price over Tachi without touching Hedera receipts or books", async () => {
    const tachi = tachiDeps();
    const { app } = build({ tachi, values: [60_000, 60_010, 59_990] });
    const challenge = await call(app, "/v1/price?pair=BTC-USD&chain=tachi");
    expect(challenge.status).toBe(402);
    expect((await challenge.json()).scheme).toBe("tachi-billing");
    const response = await call(app, "/v1/price?pair=BTC-USD&chain=tachi", payHeaders());
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ endpoint: "/v1/price", chain: "tachi:signet", pair: "BTC-USD", status: "AGREED" });
    expect(body.price).toBeCloseTo(60_000, -1);
    expect((await get(app, "/v1/receipts")).body.count).toBe(0);
    expect((await get(app, "/v1/books")).body.entries).toEqual([]);
  });

  it("keeps the Hedera flow unchanged when chain is omitted", async () => {
    const { app } = build({ tachi: tachiDeps(), middleware: paid });
    const { status, body } = await get(app, "/v1/price?pair=HBAR-USDC");
    expect(status).toBe(200);
    expect(body.chain).toBe("hedera:testnet");
  });
});

describe("GET /v1/tachi/books", () => {
  it("is separate from the Hedera books and lists Signet charges with explorer links", async () => {
    const tachi = tachiDeps({ readRemainingCap: async () => 5_000n });
    const { app } = build({ tachi });
    await call(app, "/v1/risk?asset=BTC", payHeaders());
    const { status, body } = await get(app, "/v1/tachi/books");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      configured: true,
      network: "tachi:signet",
      chainId: 1413695561,
      tokenAddress: TOKEN,
      billingAddress: BILLING,
      summary: { totalChargesCount: 1, totalTestTokensAtomic: "5000", capRejectionsCount: 0 },
      buyers: [{ address: BUYER, remainingDailyCapAtomic: "5000" }],
    });
    expect(body.entries[0].explorerTxUrl).toBe("https://signet.tachibtcscan.com/tx/tx1");
    const hedera = (await get(app, "/v1/books")).body;
    expect(JSON.stringify(hedera)).not.toMatch(/tachi/i);
  });

  it("reports unconfigured when no contract is deployed", async () => {
    const tachi = tachiDeps({ config: { ...CONFIGURED, tachiBillingAddress: undefined, tachiTokenAddress: undefined } });
    const { body } = await get(build({ tachi }).app, "/v1/tachi/books");
    expect(body).toMatchObject({ configured: false, billingAddress: null, entries: [] });
  });
});

describe("verifyCallPaidOnTachi", () => {
  const challengeId = `0x${"0".repeat(63)}1` as Hex;
  const receiptHash = `0x${"ab".repeat(32)}` as Hex;

  function receiptWith(overrides: { status?: 0 | 1; amount?: bigint; address?: string; challenge?: Hex } = {}) {
    const topics = encodeEventTopics({
      abi: BILLING_ABI,
      eventName: "CallPaid",
      args: { challengeId: overrides.challenge ?? challengeId, buyer: BUYER },
    });
    const data = encodeAbiParameters(
      [{ type: "uint256" }, { type: "bytes32" }, { type: "uint256" }, { type: "uint256" }],
      [overrides.amount ?? 5_000n, receiptHash, 5_000n, 10_000n],
    );
    return {
      getEvmReceipt: async () => ({
        status: overrides.status ?? 1,
        gas_used: 1,
        logs: [{ address: overrides.address ?? BILLING, topics, data }],
      }),
    } as never;
  }

  const input = { txHash: "0xtx", billingAddress: BILLING, expectedChallengeId: challengeId, minAmountAtomic: 5_000n };

  it("accepts a matching CallPaid log", async () => {
    const result = await verifyCallPaidOnTachi(receiptWith(), input);
    expect(result.buyer.toLowerCase()).toBe(BUYER);
    expect(result).toMatchObject({ amount: 5_000n, receiptHash, daySpent: 5_000n, dailyCap: 10_000n });
  });

  it("rejects failed transactions, wrong contracts, wrong challenges and underpayment", async () => {
    await expect(verifyCallPaidOnTachi(receiptWith({ status: 0 }), input)).rejects.toThrow(/failed/);
    await expect(verifyCallPaidOnTachi(receiptWith({ address: TOKEN }), input)).rejects.toThrow(/no matching/);
    await expect(
      verifyCallPaidOnTachi(receiptWith({ challenge: `0x${"0".repeat(63)}2` as Hex }), input),
    ).rejects.toThrow(/no matching/);
    await expect(verifyCallPaidOnTachi(receiptWith({ amount: 4_999n }), input)).rejects.toThrow(/paid 4999/);
  });
});
