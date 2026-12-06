import { describe, expect, it } from "vitest";
import { parseConfig } from "./config.js";
import { createFixtureMainnetRail } from "./test-support/mainnet-fixture.js";
import { buildAgentCard, buildDirectories, buildErc8004Registration } from "./discovery.js";
import { InsufficientSourcesError } from "./quorum/engine.js";
import type { AnswerHcsEnvelope } from "./receipts/service.js";
import { createEcdsaSigner, hashPayload } from "./signing/signer.js";
import { PRIVATE_KEY, build, get, paid } from "./test-support/app-fixture.js";

describe("free endpoints", () => {
  const { app } = build();

  it("reports health with the M2 milestone and supported pairs", async () => {
    const { body } = await get(app, "/health");
    expect(body).toMatchObject({
      status: "ok",
      milestone: "M4",
      supportedPairs: ["HBAR-USDC", "BTC-USD"],
      supportedSignalAssets: ["HBAR", "BTC"],
      signalConfigured: { jev: false, nearai: false },
      agentAccountId: "0.0.1001",
      hcsAnswersTopicId: "0.0.2001",
    });
  });

  it("serves an A2A agent card", async () => {
    const { body } = await get(app, "/.well-known/agent.json");
    expect(body.name).toBe("Vouch");
    expect(body.x402.payTo).toBe("0.0.1001");
    expect(body.skills.map((s: { id: string }) => s.id)).toEqual(["price", "signal", "receipt", "books"]);
  });

  it("serves a UCP manifest declaring the Hedera x402 payment handler", async () => {
    const { body } = await get(app, "/.well-known/ucp");
    expect(body.ucp.version).toBe("2026-08-25");
    expect(body.ucp.payment_handlers["dev.x402.hedera"][0].config.network).toBe("hedera:testnet");
    expect(body.ucp.services["dev.vouch.market_data"]).toEqual([
      { version: "2026-08-25", transport: "rest", endpoint: "http://localhost:4021/v1/price" },
      { version: "2026-08-25", transport: "a2a", endpoint: "http://localhost:4021/.well-known/agent.json" },
    ]);
  });
});

describe("GET /v1/price", () => {
  it("returns a signed, HCS-anchored AGREED answer", async () => {
    const { app, published } = build();
    const { status, body, headers } = await get(app, "/v1/price?pair=HBAR-USDC");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      endpoint: "/v1/price",
      pair: "HBAR-USDC",
      status: "AGREED",
      price: 0.1,
      priceAtomic: "5000",
      asset: "0.0.429274",
      chain: "hedera:testnet",
    });
    expect(body.sources).toHaveLength(3);
    expect(body.payloadHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(body.signerAddress).toBe(createEcdsaSigner(PRIVATE_KEY).address);
    expect(body.hcs).toMatchObject({ topicId: "0.0.2001", sequenceNumber: 1 });
    expect(body.hcs.hashScanTopicUrl).toBe("https://hashscan.io/testnet/topic/0.0.2001");
    expect(body.receiptUrl).toBe(`http://localhost:4021/v1/receipt/${body.receiptId}`);
    expect(headers.get("X-Vouch-Receipt-Id")).toBe(body.receiptId);
    expect(headers.get("X-Vouch-Price-Atomic")).toBe("5000");
    expect(published.get(1)?.payloadHash).toBe(body.payloadHash);
  });

  it("returns a DISPUTED answer at half price", async () => {
    const { app } = build({ values: [0.08, 0.1, 0.12] });
    const { body } = await get(app, "/v1/price?pair=BTC-USD&toleranceBps=100");
    expect(body).toMatchObject({ pair: "BTC-USD", status: "DISPUTED", priceAtomic: "2500", tolerancePct: 0.01 });
  });

  it("charges the quoted price even when the full quorum later disagrees with the free-only quote", async () => {
    const { app } = build({ values: [0.1, 0.1001, 0.0999], quoteValues: [0.08, 0.1, 0.12] });
    const { body, headers } = await get(app, "/v1/price");
    expect(body).toMatchObject({ status: "AGREED", priceAtomic: "2500" });
    expect(headers.get("X-Vouch-Price-Atomic")).toBe("2500");
  });

  it("rejects unsupported pairs and bad tolerance with 400 before the payment middleware", async () => {
    let paymentCalls = 0;
    const { app } = build({
      middleware: async (c) => {
        paymentCalls += 1;
        return c.json({ error: "payment required" }, 402);
      },
    });
    for (const query of ["pair=ETH-USD", "pair=SOL-USD", "pair=hbar-usdc", "toleranceBps=0", "toleranceBps=1001", "toleranceBps=x"]) {
      expect((await app.request(`/v1/price?${query}`)).status).toBe(400);
    }
    expect(paymentCalls).toBe(0);
    expect((await app.request("/v1/price")).status).toBe(402);
    expect(paymentCalls).toBe(1);
  });

  it("returns 503 when no source responds", async () => {
    const { app, quorum } = build();
    quorum.getEvaluation = async () => {
      throw new InsufficientSourcesError("none");
    };
    const { status, body } = await get(app, "/v1/price");
    expect(status).toBe(503);
    expect(body.error).toMatch(/not charged/);
  });
});

describe("receipts", () => {
  it("attaches the settled payment and serves the receipt", async () => {
    const { app } = build({ middleware: paid });
    const { body: answer } = await get(app, "/v1/price");
    const { status, body } = await get(app, `/v1/receipt/${answer.receiptId}`);
    expect(status).toBe(200);
    expect(body.payment).toMatchObject({
      paymentTxId: "0.0.7162784@1796400000.123456789",
      buyerAccountId: "0.0.9009",
      priceAtomic: "5000",
      hashScanTxUrl: "https://hashscan.io/testnet/transaction/0.0.7162784-1796400000-123456789",
    });
    expect(body.hcs.mirrorMessageUrl).toContain("/api/v1/topics/0.0.2001/messages/1");
    expect(typeof body.createdAt).toBe("string");
    expect(hashPayload(JSON.parse(body.payloadJson))).toBe(body.payloadHash);
  });

  it("returns 404 for unknown receipts", async () => {
    const { app } = build();
    expect((await app.request("/v1/receipt/nope")).status).toBe(404);
    expect((await app.request("/v1/receipt/nope/verify")).status).toBe(404);
  });

  it("verifies a receipt against the HCS message", async () => {
    const { app } = build();
    const { body: answer } = await get(app, "/v1/price");
    const { body } = await get(app, `/v1/receipt/${answer.receiptId}/verify`);
    expect(body).toMatchObject({
      valid: true,
      checks: { payloadHashMatches: true, signatureValid: true, hcsMessageMatches: true },
      hcsConsensusTimestamp: "1796400001.000000000",
      hashScanTopicUrl: "https://hashscan.io/testnet/topic/0.0.2001",
    });
  });

  it("fails verification when the HCS message differs or is missing", async () => {
    const { app, published } = build();
    const { body: answer } = await get(app, "/v1/price");
    const original = published.get(1) as AnswerHcsEnvelope;
    published.set(1, { ...original, payloadHash: `0x${"0".repeat(64)}` });
    const tampered = (await get(app, `/v1/receipt/${answer.receiptId}/verify`)).body;
    expect(tampered.valid).toBe(false);
    expect(tampered.checks.hcsMessageMatches).toBe(false);
    expect(tampered.checks.signatureValid).toBe(true);

    published.delete(1);
    const missing = (await get(app, `/v1/receipt/${answer.receiptId}/verify`)).body;
    expect(missing.valid).toBe(false);
    expect(missing.hcsConsensusTimestamp).toBeNull();
  });

  it("lists receipts with filters", async () => {
    const { app } = build({ middleware: paid });
    await get(app, "/v1/price");
    await get(app, "/v1/price?pair=BTC-USD");
    const listed = (await get(app, "/v1/receipts")).body;
    expect(listed.count).toBe(2);
    expect(listed.receipts[0]).toMatchObject({
      payment: { buyerAccountId: "0.0.9009", priceAtomic: "5000" },
      createdAt: expect.any(String),
    });
    expect((await get(app, "/v1/receipts?buyer=0.0.9009&limit=1")).body.count).toBe(1);
    expect((await get(app, "/v1/receipts?status=DISPUTED")).body.count).toBe(0);
    expect((await get(app, "/v1/receipts?endpoint=/v1/signal")).body.count).toBe(0);
    expect((await get(app, "/v1/receipts?status=BAD")).status).toBe(400);
  });
});

describe("directories", () => {
  it("always lists Blocky402 Bazaar and adds HOL and AgentBazaar only when configured", () => {
    const bare = buildDirectories(parseConfig({}));
    expect(bare.map((d) => d.name)).toEqual(["Blocky402 Bazaar"]);
    expect(bare[0]).toMatchObject({ url: "https://api.testnet.blocky402.com/discovery/resources" });

    const full = parseConfig({ HOL_UAID: "uaid:aid:abc;uid=0", AGENTBAZAAR_AGENT_ID: "agt_123", PUBLIC_BASE_URL: "https://v.test" });
    const directories = buildDirectories(full);
    expect(directories.map((d) => d.name)).toEqual(["Blocky402 Bazaar", "Hashgraph Online Registry Broker", "AgentBazaar"]);
    expect(directories[0]).toMatchObject({ resources: ["https://v.test/v1/price", "https://v.test/v1/signal"] });
    expect(directories[1]).toMatchObject({ uaid: "uaid:aid:abc;uid=0", url: "https://hol.org/registry/agent/uaid%3Aaid%3Aabc%3Buid%3D0" });
    expect(directories[2]).toMatchObject({ agentId: "agt_123", url: "https://agentbazaar.app/" });
    expect(buildAgentCard(full, "5000")).toMatchObject({ hcs14Uaid: "uaid:aid:abc;uid=0", directories });
  });

  it("exposes directories on /health and the agent card", async () => {
    const { app } = build();
    const health = (await get(app, "/health")).body;
    expect(health.hcs14Uaid).toBeNull();
    expect(health.directories.map((d: { name: string }) => d.name)).toEqual(["Blocky402 Bazaar"]);
    const card = (await get(app, "/.well-known/agent.json")).body;
    expect(card.directories).toEqual(health.directories);
    expect(card.hcs14Uaid).toBeNull();
  });
});

describe("ERC-8004 registration file", () => {
  it("serves the registration with services and no registrations before minting", async () => {
    const { app } = build();
    const { status, body } = await get(app, "/.well-known/erc8004.json");
    expect(status).toBe(200);
    expect(body).toMatchObject({
      type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
      name: "Vouch",
      active: true,
      x402Support: true,
      hederaAccountId: "0.0.1001",
      registrations: [],
      supportedTrust: ["reputation"],
    });
    expect(body.services.map((s: { name: string }) => s.name)).toEqual(["A2A", "UCP", "web", "x402"]);
    expect(body.services[0].endpoint).toBe("http://localhost:4021/.well-known/agent.json");
  });

  it("lists the on-chain registration, ENS name and UAID once configured", () => {
    const file = buildErc8004Registration(
      parseConfig({ ERC8004_AGENT_ID: "7", ENS_NAME: "vouch.eth", HOL_UAID: "uaid:aid:x" }),
    );
    expect(file).toMatchObject({
      registrations: [{ agentId: 7, agentRegistry: "eip155:296:0x8004A818BFB912233c491871b3d84c89A494BD9e" }],
      ensName: "vouch.eth",
      hcs14Uaid: "uaid:aid:x",
    });
  });

  it("exposes the ERC-8004 id and ENS name on /health", async () => {
    const health = (await get(build().app, "/health")).body;
    expect(health).toMatchObject({ erc8004AgentId: null, ensName: null });
  });
});

describe("GET /v1/identity", () => {
  const ens = {
    ensName: "vouch.eth",
    resolved: true,
    resolverAddress: "0x1111111111111111111111111111111111111111" as const,
    ethAddress: "0x17a3bed8ba42065714abd54634c8682b59e35a45" as const,
    ensip25Key: "agent-registration[0x00010000020128148004a818bfb912233c491871b3d84c89a494bd9e][248]",
    ensip25Verified: true,
    textRecords: { "agent-endpoint[a2a]": "https://v.test/.well-known/agent.json" },
    ensip31Raw: "0x0001000002012800" as const,
    ensip31Decoded: [{ version: 1, chainType: 0, chainId: 296n, address: null }],
    eacDelegatedToAgent: true,
    explorerUrl: "https://sepolia.explorer.ens.domains/name/vouch.eth",
    appUrl: "https://sepolia.app.ens.domains/vouch.eth",
  };

  it("returns the Hedera account, ERC-8004 id, HCS-14 and directories with ens null when unset", async () => {
    const { status, body } = await get(build().app, "/v1/identity");
    expect(status).toBe(200);
    expect(body.hedera).toMatchObject({ accountId: "0.0.1001", hcsAnswersTopicId: "0.0.2001" });
    expect(body.erc8004).toMatchObject({
      agentRegistry: "eip155:296:0x8004A818BFB912233c491871b3d84c89A494BD9e",
      contractId: "0.0.7919997",
      registrationUrl: "http://localhost:4021/.well-known/erc8004.json",
    });
    expect(body.hcs14).toEqual({ uaid: null, registryUrl: null });
    expect(body.ens).toBeNull();
    expect(body.directories[0].name).toBe("Blocky402 Bazaar");
  });

  it("includes the resolved ENS identity and caches the lookup", async () => {
    let lookups = 0;
    const { app } = build({
      resolveEns: async () => {
        lookups += 1;
        return ens;
      },
    });
    const first = (await get(app, "/v1/identity")).body;
    await get(app, "/v1/identity");
    expect(first.ens).toMatchObject({ ensName: "vouch.eth", resolved: true, ensip25Verified: true, eacDelegatedToAgent: true });
    expect(first.ens.ensip31Decoded).toEqual([{ version: 1, chainType: 0, chainId: "296", address: null }]);
    expect(lookups).toBe(1);
  });
});

describe("error boundaries", () => {
  it("returns clean JSON for unknown routes", async () => {
    const { status, body } = await get(build().app, "/nonexistent");
    expect(status).toBe(404);
    expect(body).toEqual({ error: "not found" });
  });

  it("returns a clean JSON 500 without leaking details when a route throws", async () => {
    const { app } = build({
      resolveEns: async () => {
        throw new Error("secret-detail at /internal/path");
      },
    });
    const response = await app.request("/v1/identity");
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(JSON.parse(text)).toEqual({ error: "internal server error" });
    expect(text).not.toContain("secret-detail");
    expect(text).not.toContain("/internal/path");
  });
});

describe("GET /v1/track-record", () => {
  it("splits testnet and mainnet and only counts HCS-anchored receipts", async () => {
    const { rail } = createFixtureMainnetRail();
    const { app } = build({ middleware: paid, mainnet: rail });
    const sig = (network: string) => ({ "PAYMENT-SIGNATURE": Buffer.from(JSON.stringify({ accepted: { network } })).toString("base64") });
    await app.request("/v1/price?pair=HBAR-USDC", { headers: sig("hedera:testnet") });
    await app.request("/v1/price?pair=HBAR-USDC", { headers: sig("hedera:mainnet") });
    await app.request("/v1/signal?asset=HBAR", { headers: sig("hedera:mainnet") });
    const { status, body } = await get(app, "/v1/track-record");
    expect(status).toBe(200);
    expect(typeof body.generatedAt).toBe("string");
    expect(body.testnet).toMatchObject({ network: "hedera:testnet", hcsAnswersTopicId: "0.0.2001", totalAnswers: 1, priceAnswers: 1, signalAnswers: 0 });
    expect(body.mainnet).toMatchObject({ network: "hedera:mainnet", hcsAnswersTopicId: "0.0.3001", totalAnswers: 2, priceAnswers: 1, signalAnswers: 1 });
    expect(body.mainnet.hcsAnswersTopicUrl).toBe("https://hashscan.io/mainnet/topic/0.0.3001");
    expect(body.mainnet.agreedExamples[0].hcsMirrorMessageUrl).toContain("https://mainnet.mirror.test/api/v1/topics/0.0.3001/messages/");
  });

  it("returns mainnet null when mainnet is not configured", async () => {
    const body = (await get(build().app, "/v1/track-record")).body;
    expect(body.mainnet).toBeNull();
    expect(body.testnet.totalAnswers).toBe(0);
  });
});
