import { afterEach, describe, expect, it } from "vitest";
import { Hono } from "hono";
import { detectRequestedHederaNetwork, createHederaX402Middleware } from "./chains/hedera/x402.js";
import { build, get, paid } from "./test-support/app-fixture.js";
import { MAINNET_MIRROR, createFixtureMainnetRail } from "./test-support/mainnet-fixture.js";
import { signalVote } from "./test-support/signal-fixture.js";

const mainnetHeader = Buffer.from(JSON.stringify({ accepted: { network: "hedera:mainnet" } })).toString("base64");
const testnetHeader = Buffer.from(JSON.stringify({ accepted: { network: "hedera:testnet" } })).toString("base64");
const MAINNET_ENV = {
  MAINNET_AGENT_ACCOUNT_ID: "0.0.10976861",
  MAINNET_HCS_ANSWERS_TOPIC_ID: "0.0.10976865",
  MAINNET_HCS_LEDGER_TOPIC_ID: "0.0.10976867",
};

const callWith = (app: ReturnType<typeof build>["app"], path: string, header?: string) =>
  app.request(path, { headers: header ? { "PAYMENT-SIGNATURE": header } : {} });

describe("detectRequestedHederaNetwork", () => {
  it("reads the accepted network from the payment signature", () => {
    expect(detectRequestedHederaNetwork(mainnetHeader)).toBe("hedera:mainnet");
    expect(detectRequestedHederaNetwork(testnetHeader)).toBe("hedera:testnet");
    expect(detectRequestedHederaNetwork(undefined)).toBe("hedera:testnet");
    expect(detectRequestedHederaNetwork("not base64 json")).toBe("hedera:testnet");
  });
});

describe("dual-network 402 challenge", () => {
  const original = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = original;
  });

  it("offers both hedera:testnet and hedera:mainnet", async () => {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (!url.endsWith("/supported")) return new Response("{}", { status: 404 });
      const network = url.startsWith("https://mainnet.facilitator") ? "hedera:mainnet" : "hedera:testnet";
      const feePayer = network === "hedera:mainnet" ? "0.0.10571514" : "0.0.7162784";
      return new Response(
        JSON.stringify({ kinds: [{ x402Version: 2, scheme: "exact", network, extra: { feePayer } }], extensions: [], signers: {} }),
      );
    }) as typeof fetch;
    const app = new Hono();
    app.use(
      createHederaX402Middleware({
        blocky402Url: "https://testnet.facilitator.test",
        agentAccountId: "0.0.1001",
        usdcTokenId: "0.0.429274",
        priceUsdcAtomic: "5000",
        network: "hedera:testnet",
        publicBaseUrl: "http://localhost:4021",
        mainnet: { blocky402Url: "https://mainnet.facilitator.test", agentAccountId: "0.0.10976861", usdcTokenId: "0.0.456858" },
      }),
    );
    app.get("/v1/price", (c) => c.json({ ok: true }));
    const response = await app.request("/v1/price?pair=HBAR-USDC");
    expect(response.status).toBe(402);
    const required = JSON.parse(Buffer.from(response.headers.get("PAYMENT-REQUIRED") ?? "", "base64").toString());
    const networks = required.accepts.map((a: { network: string }) => a.network).sort();
    expect(networks).toEqual(["hedera:mainnet", "hedera:testnet"]);
    const mainnetAccept = required.accepts.find((a: { network: string }) => a.network === "hedera:mainnet");
    expect(mainnetAccept).toMatchObject({ payTo: "0.0.10976861", asset: "0.0.456858", amount: "5000" });
  });
});

describe("mainnet /v1/price", () => {
  it("answers from the 4 free sources with an explicit notice and writes only to the mainnet rail", async () => {
    const { rail, published } = createFixtureMainnetRail();
    const { app } = build({ middleware: paid, mainnet: rail });
    const response = await callWith(app, "/v1/price?pair=HBAR-USDC", mainnetHeader);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Vouch-Network")).toBe("hedera:mainnet");
    expect(body).toMatchObject({
      chain: "hedera:mainnet",
      status: "AGREED",
      sourcePolicy: "mainnet_free_sources_only",
      notice: "Hedera mainnet uses the 4 free sources (oracle7.lien.eth is testnet-only)",
      asset: "0.0.456858",
      priceAtomic: "5000",
    });
    expect(body.sources).toHaveLength(4);
    expect(body.sources.some((s: { source: string }) => s.source === "oracle7")).toBe(false);
    expect(body.hcs).toMatchObject({ topicId: "0.0.3001" });
    expect(body.hcs.hashScanTxUrl).toMatch(/^https:\/\/hashscan\.io\/mainnet\//);
    expect(body.hcs.mirrorMessageUrl.startsWith(MAINNET_MIRROR)).toBe(true);
    expect(published.size).toBe(1);

    const mainnetBooks = (await get(app, "/v1/books?network=mainnet")).body;
    expect(mainnetBooks.summary.paidCallsTotal).toBe(1);
    expect(mainnetBooks.entries.some((e: { category: string }) => e.category === "x402_sale")).toBe(true);
    expect(mainnetBooks.entries[0].hashScanTxUrl).toMatch(/hashscan\.io\/mainnet/);
    const testnetBooks = (await get(app, "/v1/books")).body;
    expect(testnetBooks.entries).toEqual([]);
    expect((await get(app, "/v1/receipts")).body.count).toBe(0);
    expect((await get(app, "/v1/receipts?network=mainnet")).body.count).toBe(1);
  });

  it("keeps testnet behaviour (oracle-style 3 sources, no notice) for testnet payments", async () => {
    const { rail } = createFixtureMainnetRail();
    const { app } = build({ middleware: paid, mainnet: rail });
    const body = await (await callWith(app, "/v1/price?pair=HBAR-USDC", testnetHeader)).json();
    expect(body.chain).toBe("hedera:testnet");
    expect(body.sourcePolicy).toBeUndefined();
    expect(body.sources).toHaveLength(3);
    expect((await get(app, "/v1/books?network=mainnet")).body.entries).toEqual([]);
  });
});

describe("mainnet /v1/signal", () => {
  it("logs classifier costs only to the mainnet books", async () => {
    const { rail } = createFixtureMainnetRail({
      votes: [signalVote("jev", "neutral", { probability: 0.7 }), signalVote("qwen", "neutral"), signalVote("glm", "neutral")],
    });
    const { app } = build({ middleware: paid, mainnet: rail });
    const response = await callWith(app, "/v1/signal?asset=HBAR", mainnetHeader);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body).toMatchObject({ chain: "hedera:mainnet", status: "AGREED", assetToken: "0.0.456858" });
    expect(body.votes).toHaveLength(3);
    const mainnetBooks = (await get(app, "/v1/books?network=mainnet")).body;
    const categories = mainnetBooks.entries.map((e: { category: string }) => e.category);
    expect(categories).toContain("jev_classify");
    expect(categories).toContain("nearai_classify");
    expect(categories).toContain("hcs_answer_fee");
    expect(mainnetBooks.marginPerSale[0].marginUsd).toBeGreaterThan(0);
    const testnetCategories = (await get(app, "/v1/books")).body.entries.map((e: { category: string }) => e.category);
    expect(testnetCategories).toEqual([]);
  });
});

describe("receipts across networks", () => {
  it("serves and verifies mainnet receipts with mainnet links and mirror", async () => {
    const { rail } = createFixtureMainnetRail();
    const { app } = build({ middleware: paid, mainnet: rail });
    const answer = await (await callWith(app, "/v1/price?pair=HBAR-USDC", mainnetHeader)).json();
    const receipt = await get(app, `/v1/receipt/${answer.receiptId}`);
    expect(receipt.status).toBe(200);
    expect(receipt.body.chain).toBe("hedera:mainnet");
    expect(receipt.body.payment.hashScanTxUrl).toMatch(/hashscan\.io\/mainnet\/transaction/);
    const verify = await get(app, `/v1/receipt/${answer.receiptId}/verify`);
    expect(verify.body).toMatchObject({ valid: true, checks: { payloadHashMatches: true, signatureValid: true, hcsMessageMatches: true } });
    expect(verify.body.mirrorMessageUrl.startsWith(MAINNET_MIRROR)).toBe(true);
    expect(verify.body.hashScanTopicUrl).toBe("https://hashscan.io/mainnet/topic/0.0.3001");
  });

  it("still serves testnet receipts first", async () => {
    const { rail } = createFixtureMainnetRail();
    const { app } = build({ middleware: paid, mainnet: rail });
    const answer = await (await callWith(app, "/v1/price?pair=HBAR-USDC", testnetHeader)).json();
    const verify = await get(app, `/v1/receipt/${answer.receiptId}/verify`);
    expect(verify.body.valid).toBe(true);
    expect(verify.body.hashScanTopicUrl).toBe("https://hashscan.io/testnet/topic/0.0.2001");
  });
});

describe("books and discovery", () => {
  it("validates the network query and serves mainnet CSV", async () => {
    const { rail } = createFixtureMainnetRail();
    const { app } = build({ mainnet: rail });
    expect((await get(app, "/v1/books?network=invalid")).status).toBe(400);
    expect((await app.request("/v1/books.csv?network=invalid")).status).toBe(400);
    expect((await app.request("/v1/books.csv?network=mainnet")).status).toBe(200);
    expect((await get(build().app, "/v1/books?network=mainnet")).status).toBe(404);
    expect((await get(build().app, "/v1/receipts?network=mainnet")).status).toBe(404);
  });

  it("lists the mainnet rail in health, agent card, ucp, erc8004 and identity when configured", async () => {
    const { app } = build({ env: MAINNET_ENV });
    const expected = { agentAccountId: "0.0.10976861", usdcTokenId: "0.0.456858", hcsAnswersTopicId: "0.0.10976865", hcsLedgerTopicId: "0.0.10976867", facilitator: "https://api.blocky402.com" };
    for (const path of ["/health", "/.well-known/agent.json", "/.well-known/ucp", "/.well-known/erc8004.json", "/v1/identity"]) {
      const body = (await get(app, path)).body;
      const info = path === "/v1/identity" ? body.mainnet : body.mainnet;
      expect(info, path).toMatchObject(expected);
    }
    const note = "No canonical ERC-8004 IdentityRegistry is deployed on Hedera mainnet (chain 295) yet; active registration is #248 on Hedera testnet (chain 296).";
    expect((await get(app, "/.well-known/agent.json")).body.erc8004Note).toBe(note);
    expect((await get(app, "/.well-known/erc8004.json")).body.note).toBe(note);
  });

  it("omits the mainnet block when mainnet is not configured", async () => {
    expect((await get(build().app, "/health")).body.mainnet).toBeNull();
  });
});
