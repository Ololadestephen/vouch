import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { fetchTopicMessage, hashScanTopicUrl, mirrorTopicMessageUrl } from "./chains/hedera/client.js";
import type { BooksService } from "./books/types.js";
import type { AgentConfig } from "./config.js";
import { buildAgentCard, buildDirectories, buildErc8004Registration, buildUcpManifest } from "./discovery.js";
import type { QuorumService } from "./quorum/service.js";
import { type EnsResolver, createIdentityService } from "./identity/service.js";
import { type QuorumStatus, SUPPORTED_PAIRS } from "./quorum/types.js";
import { createReceiptView } from "./receipt-view.js";
import type { HcsMessageFetcher, ReceiptService } from "./receipts/service.js";
import { PRICE_ATOMIC_HEADER, RECEIPT_ID_HEADER, type TachiRouteDeps, registerAnswerRoutes } from "./routes/index.js";
import type { SignalService } from "./signal/service.js";
import { SUPPORTED_SIGNAL_ASSETS } from "./signal/types.js";

const MILESTONE = "M4";
const DEFAULT_LIST_LIMIT = 50;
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
};

function parseLimit(raw: string | null): number {
  const limit = Number(raw ?? DEFAULT_LIST_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIST_LIMIT) : DEFAULT_LIST_LIMIT;
}

export function createAgentApp(options: AgentAppOptions): Hono {
  const { config, x402Middleware, quorum, quoteQuorum, signal, receipts, books, tachi } = options;
  const fetchHcsMessage: HcsMessageFetcher =
    options.fetchHcsMessage ?? ((topicId, sequence) => fetchTopicMessage(config.mirrorUrl, topicId, sequence));
  const view = createReceiptView(config);
  const identity = createIdentityService(config, options.resolveEns);
  const app = new Hono();
  app.use(
    "*",
    cors({
      origin: "*",
      exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE", "X-Tachi-Payment-Required", RECEIPT_ID_HEADER, PRICE_ATOMIC_HEADER],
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

  registerAnswerRoutes(app, { config, x402Middleware, quorum, quoteQuorum, signal, receipts, books, view, tachi });

  app.get("/v1/books", async (c) => c.json(await books.getBooks()));

  app.get("/v1/books.csv", (c) =>
    c.body(books.getCsv(), 200, {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="vouch-books.csv"',
    }),
  );

  app.get("/v1/receipts", (c) => {
    const params = new URL(c.req.url).searchParams;
    const status = params.get("status");
    if (status !== null && status !== "AGREED" && status !== "DISPUTED") {
      return c.json({ error: "status must be AGREED or DISPUTED" }, 400);
    }
    const list = receipts.list({
      endpoint: params.get("endpoint") ?? undefined,
      status: (status as QuorumStatus | null) ?? undefined,
      buyer: params.get("buyer") ?? undefined,
      limit: parseLimit(params.get("limit")),
    });
    return c.json({ count: list.length, receipts: list.map(view.receipt) });
  });

  app.get("/v1/receipt/:id", (c) => {
    const receipt = receipts.get(c.req.param("id"));
    if (!receipt) return c.json({ error: "receipt not found" }, 404);
    return c.json({ ...view.receipt(receipt), payloadJson: receipt.payloadJson });
  });

  app.get("/v1/receipt/:id/verify", async (c) => {
    const verification = await receipts.verify(c.req.param("id"), fetchHcsMessage);
    if (!verification) return c.json({ error: "receipt not found" }, 404);
    const hcs = receipts.get(verification.receiptId)?.hcs;
    return c.json({
      ...verification,
      mirrorMessageUrl: hcs ? mirrorTopicMessageUrl(config.mirrorUrl, hcs.topicId, hcs.sequenceNumber) : null,
      hashScanTopicUrl: hcs ? hashScanTopicUrl(hcs.topicId) : null,
    });
  });

  return app;
}
