import { Hono, type Context, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { fetchTopicMessage, hashScanTopicUrl, mirrorTopicMessageUrl } from "./chains/hedera/client.js";
import type { BooksService } from "./books/types.js";
import type { AgentConfig } from "./config.js";
import { buildAgentCard, buildDirectories, buildErc8004Registration, buildMainnetInfo, buildUcpManifest } from "./discovery.js";
import type { QuorumService } from "./quorum/service.js";
import { type EnsResolver, createIdentityService } from "./identity/service.js";
import { type QuorumStatus, SUPPORTED_PAIRS } from "./quorum/types.js";
import { computeNetworkTrackRecord } from "./track-record/service.js";
import { createReceiptView } from "./receipt-view.js";
import { IdempotencyStore } from "./storage/idempotency-db.js";
import { IDEMPOTENCY_REPLAYED_HEADER } from "./routes/idempotency.js";
import { type HederaRail, NETWORK_HEADER } from "./wiring/rail.js";
import type { HcsMessageFetcher, ReceiptService } from "./receipts/service.js";
import { PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER, type TachiRouteDeps, registerAnswerRoutes } from "./routes/index.js";
import type { SignalService } from "./signal/service.js";
import { SUPPORTED_SIGNAL_ASSETS } from "./signal/types.js";

const MILESTONE = "M4";
const DEFAULT_LIST_LIMIT = 50;
const TRACK_RECORD_LIMIT = 10_000;
const MAX_LIST_LIMIT = 200;

export type AgentAppOptions = {
  config: AgentConfig;
  x402Middleware: MiddlewareHandler;
  quorum: QuorumService;
  quoteQuorum: QuorumService;
  signal: SignalService;
  receipts: ReceiptService;
  books: BooksService;
  fetchHcsMessage?: HcsMessageFetcher;
  resolveEns?: EnsResolver;
  tachi?: TachiRouteDeps;
  mainnet?: HederaRail;
  idempotency?: IdempotencyStore;
};

function parseLimit(raw: string | null): number {
  const limit = Number(raw ?? DEFAULT_LIST_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIST_LIMIT) : DEFAULT_LIST_LIMIT;
}

export function createAgentApp(options: AgentAppOptions): Hono {
  const { config, x402Middleware, quorum, quoteQuorum, signal, receipts, books, tachi, mainnet } = options;
  const idempotency = options.idempotency ?? new IdempotencyStore(":memory:");
  const fetchHcsMessage: HcsMessageFetcher =
    options.fetchHcsMessage ?? ((topicId, sequence) => fetchTopicMessage(config.mirrorUrl, topicId, sequence));
  const view = createReceiptView(config);
  const testnet: HederaRail = {
    network: config.network,
    agentAccountId: config.agentAccountId ?? "",
    hcsAnswersTopicId: config.hcsAnswersTopicId ?? "",
    usdcTokenId: config.usdcTokenId,
    mirrorUrl: config.mirrorUrl,
    quorum,
    quoteQuorum,
    signal,
    receipts,
    books,
    view,
    fetchHcsMessage,
    close: () => undefined,
  };
  const railsInOrder = [testnet, ...(mainnet ? [mainnet] : [])];
  const railByQuery = (c: Context): HederaRail | "invalid" | "unconfigured" => {
    const network = new URL(c.req.url).searchParams.get("network") ?? "testnet";
    if (network === "testnet") return testnet;
    if (network !== "mainnet") return "invalid";
    return mainnet ?? "unconfigured";
  };
  const rejectRail = (c: Context, rail: HederaRail | "invalid" | "unconfigured") =>
    rail === "invalid"
      ? c.json({ error: "network must be testnet or mainnet" }, 400)
      : c.json({ error: "hedera mainnet is not configured on this agent" }, 404);
  const identity = createIdentityService(config, options.resolveEns);
  const app = new Hono();
  app.use(
    "*",
    cors({
      origin: "*",
      exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE", "X-Tachi-Payment-Required", RECEIPT_ID_HEADER, PRICE_ATOMIC_HEADER, NETWORK_HEADER, IDEMPOTENCY_REPLAYED_HEADER],
    }),
  );

  app.get("/health", (c) =>
    c.json({
      status: "ok",
      milestone: MILESTONE,
      network: config.network,
      supportedPairs: SUPPORTED_PAIRS,
      supportedSignalAssets: SUPPORTED_SIGNAL_ASSETS,
      signalConfigured: { jev: Boolean(config.typesafeApiKey), nearai: Boolean(config.nearaiApiKey) },
      mainnet: buildMainnetInfo(config),
      directories: buildDirectories(config),
      hcs14Uaid: config.holUaid ?? null,
      erc8004AgentId: config.erc8004AgentId ?? null,
      ensName: config.ensName ?? null,
      agentAccountId: config.agentAccountId ?? null,
      usdcTokenId: config.usdcTokenId,
      priceUsdcAtomic: config.priceUsdcAtomic,
      currentBasePriceAtomic: books.getCurrentBasePriceAtomic(),
      paidInputsPaused: books.isPaidInputsPaused(),
      hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
      hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
    }),
  );

  app.get("/.well-known/agent.json", (c) => c.json(buildAgentCard(config, books.getCurrentBasePriceAtomic())));
  app.get("/.well-known/ucp", (c) => c.json(buildUcpManifest(config)));
  app.notFound((c) => c.json({ error: "not found" }, 404));
  app.onError((error, c) => {
    console.error("unhandled error:", error instanceof Error ? error.message : String(error));
    return c.json({ error: "internal server error" }, 500);
  });
  app.get("/v1/identity", async (c) => c.json(await identity.get()));
  app.get("/.well-known/erc8004.json", (c) => c.json(buildErc8004Registration(config)));

  registerAnswerRoutes(app, { config, x402Middleware, quorum, quoteQuorum, signal, receipts, books, view, tachi, testnet, mainnet, idempotency });

  app.get("/v1/track-record", (c) => {
    const compute = (rail: HederaRail) =>
      computeNetworkTrackRecord({
        network: rail.network,
        hcsAnswersTopicId: rail.hcsAnswersTopicId,
        mirrorUrl: rail.mirrorUrl,
        publicBaseUrl: config.publicBaseUrl,
        receipts: rail.receipts.list({ limit: TRACK_RECORD_LIMIT }),
      });
    return c.json({
      generatedAt: new Date().toISOString(),
      testnet: compute(testnet),
      mainnet: mainnet ? compute(mainnet) : null,
    });
  });

  app.get("/v1/books", async (c) => {
    const rail = railByQuery(c);
    if (typeof rail === "string") return rejectRail(c, rail);
    return c.json(await rail.books.getBooks());
  });

  app.get("/v1/books.csv", (c) => {
    const rail = railByQuery(c);
    if (typeof rail === "string") return rejectRail(c, rail);
    return c.body(rail.books.getCsv(), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="vouch-books.csv"',
    });
  });

  app.get("/v1/receipts", (c) => {
    const rail = railByQuery(c);
    if (typeof rail === "string") return rejectRail(c, rail);
    const params = new URL(c.req.url).searchParams;
    const status = params.get("status");
    if (status !== null && status !== "AGREED" && status !== "DISPUTED") {
      return c.json({ error: "status must be AGREED or DISPUTED" }, 400);
    }
    const list = rail.receipts.list({
      endpoint: params.get("endpoint") ?? undefined,
      status: (status as QuorumStatus | null) ?? undefined,
      buyer: params.get("buyer") ?? undefined,
      limit: parseLimit(params.get("limit")),
    });
    return c.json({ count: list.length, receipts: list.map(rail.view.receipt) });
  });

  const findReceipt = (id: string) => {
    for (const rail of railsInOrder) {
      const receipt = rail.receipts.get(id);
      if (receipt) return { rail, receipt };
    }
    return undefined;
  };

  app.get("/v1/receipt/:id", (c) => {
    const found = findReceipt(c.req.param("id"));
    if (!found) return c.json({ error: "receipt not found" }, 404);
    return c.json({ ...found.rail.view.receipt(found.receipt), payloadJson: found.receipt.payloadJson });
  });

  app.get("/v1/receipt/:id/verify", async (c) => {
    const found = findReceipt(c.req.param("id"));
    if (!found) return c.json({ error: "receipt not found" }, 404);
    const { rail } = found;
    const verification = await rail.receipts.verify(found.receipt.id, rail.fetchHcsMessage);
    if (!verification) return c.json({ error: "receipt not found" }, 404);
    const hcs = found.receipt.hcs;
    return c.json({
      ...verification,
      mirrorMessageUrl: hcs ? mirrorTopicMessageUrl(rail.mirrorUrl, hcs.topicId, hcs.sequenceNumber) : null,
      hashScanTopicUrl: hcs ? hashScanTopicUrl(hcs.topicId, rail.network) : null,
    });
  });

  return app;
}
