import { x402Client, x402HTTPClient } from "@x402/core/client";
import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import {
  fetchTopicMessage,
  hashScanTopicUrl,
  hashScanTxUrl,
  mirrorTopicMessageUrl,
} from "./chains/hedera/client.js";
import { PRICE_DESCRIPTION, readSettlement } from "./chains/hedera/x402.js";
import type { BooksService } from "./books/types.js";
import type { AgentConfig } from "./config.js";
import { quoteAtomicFor } from "./pricing/resolver.js";
import { parsePriceQuery } from "./pricing/query.js";
import { InsufficientSourcesError } from "./quorum/engine.js";
import type { QuorumService } from "./quorum/service.js";
import { type QuorumStatus, SUPPORTED_PAIRS } from "./quorum/types.js";
import { type HcsMessageFetcher, PRICE_ENDPOINT, type ReceiptService, parsePricePayload } from "./receipts/service.js";
import type { StoredReceipt } from "./storage/receipts-db.js";

const MILESTONE = "M3";
const UCP_VERSION = "2026-08-25";
const RECEIPT_ID_HEADER = "X-Vouch-Receipt-Id";
const PRICE_ATOMIC_HEADER = "X-Vouch-Price-Atomic";
const DEFAULT_LIST_LIMIT = 50;
const MAX_LIST_LIMIT = 200;

export type AgentAppOptions = {
  config: AgentConfig;
  x402Middleware: MiddlewareHandler;
  quorum: QuorumService;
  quoteQuorum: QuorumService;
  receipts: ReceiptService;
  books: BooksService;
  fetchHcsMessage?: HcsMessageFetcher;
};

function parseLimit(raw: string | null): number {
  const limit = Number(raw ?? DEFAULT_LIST_LIMIT);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIST_LIMIT) : DEFAULT_LIST_LIMIT;
}

export function createAgentApp(options: AgentAppOptions): Hono {
  const { config, x402Middleware, quorum, quoteQuorum, receipts, books } = options;
  const fetchHcsMessage: HcsMessageFetcher =
    options.fetchHcsMessage ?? ((topicId, sequence) => fetchTopicMessage(config.mirrorUrl, topicId, sequence));
  const settlementReader = new x402HTTPClient(new x402Client());
  const app = new Hono();
  app.use(
    "*",
    cors({
      origin: "*",
      exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE", RECEIPT_ID_HEADER, PRICE_ATOMIC_HEADER],
    }),
  );
  const priceUrl = `${config.publicBaseUrl}${PRICE_ENDPOINT}`;
  const receiptUrl = (id: string) => `${config.publicBaseUrl}/v1/receipt/${id}`;
  const hedera = {
    network: config.network,
    accountId: config.agentAccountId ?? null,
    hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
    hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
  };
  const paymentTerms = () => ({
    version: 2,
    scheme: "exact",
    network: config.network,
    asset: config.usdcTokenId,
    payTo: config.agentAccountId ?? null,
    basePriceAtomic: books.getCurrentBasePriceAtomic(),
    facilitator: config.blocky402Url,
  });

  function receiptView(receipt: StoredReceipt) {
    const payload = parsePricePayload(receipt.payloadJson);
    return {
      receiptId: receipt.id,
      endpoint: receipt.endpoint,
      pair: payload.pair,
      price: receipt.price,
      status: receipt.status,
      spreadPct: payload.spreadPct,
      tolerancePct: payload.tolerancePct,
      sources: payload.sources,
      failedSources: payload.failedSources,
      timestamp: payload.timestamp,
      payloadHash: receipt.payloadHash,
      signature: receipt.signature,
      signerAddress: receipt.signerAddress,
      chain: receipt.chain,
      hcs: receipt.hcs && {
        ...receipt.hcs,
        hashScanTxUrl: hashScanTxUrl(receipt.hcs.transactionId),
        hashScanTopicUrl: hashScanTopicUrl(receipt.hcs.topicId),
        mirrorMessageUrl: mirrorTopicMessageUrl(config.mirrorUrl, receipt.hcs.topicId, receipt.hcs.sequenceNumber),
      },
      receiptUrl: receiptUrl(receipt.id),
      createdAt: receipt.createdAt,
      payment: receipt.payment && { ...receipt.payment, hashScanTxUrl: hashScanTxUrl(receipt.payment.paymentTxId) },
    };
  }

  app.get("/health", (c) =>
    c.json({
      status: "ok",
      milestone: MILESTONE,
      network: config.network,
      supportedPairs: SUPPORTED_PAIRS,
      agentAccountId: config.agentAccountId ?? null,
      usdcTokenId: config.usdcTokenId,
      priceUsdcAtomic: config.priceUsdcAtomic,
      currentBasePriceAtomic: books.getCurrentBasePriceAtomic(),
      paidInputsPaused: books.isPaidInputsPaused(),
      hcsAnswersTopicId: config.hcsAnswersTopicId ?? null,
      hcsLedgerTopicId: config.hcsLedgerTopicId ?? null,
    }),
  );

  app.get("/.well-known/agent.json", (c) =>
    c.json({
      name: "Vouch",
      description:
        "An AI agent on Hedera that sells checked market data to other agents over x402 and keeps public books.",
      url: config.publicBaseUrl,
      version: "0.2.0",
      capabilities: { streaming: false, pushNotifications: false },
      defaultInputModes: ["application/json"],
      defaultOutputModes: ["application/json"],
      skills: [
        {
          id: "price",
          name: "Verified price feed",
          description: PRICE_DESCRIPTION,
          tags: ["market-data", "price", "hedera", "x402"],
          endpoint: priceUrl,
          pairs: SUPPORTED_PAIRS,
        },
        {
          id: "receipt",
          name: "Answer receipts",
          description: "Free lookup and verification of past answers: signature, payload hash and HCS message.",
          tags: ["provenance", "hcs"],
          endpoint: `${config.publicBaseUrl}/v1/receipt/{id}`,
        },
        {
          id: "books",
          name: "Public books",
          description: "Live revenue, costs, margin per sale and pricing rule, with HashScan and HCS proofs.",
          tags: ["ledger", "transparency"],
          endpoint: `${config.publicBaseUrl}/v1/books`,
        },
      ],
      x402: paymentTerms(),
      hedera,
    }),
  );

  app.get("/.well-known/ucp", (c) =>
    c.json({
      ucp: {
        version: UCP_VERSION,
        services: {
          "dev.vouch.market_data": [
            { version: UCP_VERSION, transport: "rest", endpoint: priceUrl },
            { version: UCP_VERSION, transport: "a2a", endpoint: `${config.publicBaseUrl}/.well-known/agent.json` },
          ],
        },
        capabilities: {
          "dev.vouch.market_data.price": [{ version: UCP_VERSION, pairs: SUPPORTED_PAIRS }],
          "dev.vouch.market_data.receipt": [
            { version: UCP_VERSION, endpoint: `${config.publicBaseUrl}/v1/receipt/{id}` },
            { version: UCP_VERSION, endpoint: `${config.publicBaseUrl}/v1/receipts` },
          ],
          "dev.vouch.market_data.books": [{ version: UCP_VERSION, endpoint: `${config.publicBaseUrl}/v1/books` }],
        },
        payment_handlers: {
          "dev.x402.hedera": [
            {
              id: "x402-hedera",
              version: "2",
              config: {
                scheme: "exact",
                network: config.network,
                asset: config.usdcTokenId,
                pay_to: config.agentAccountId ?? null,
                facilitator: config.blocky402Url,
              },
            },
          ],
        },
      },
    }),
  );

  app.use(PRICE_ENDPOINT, async (c, next) => {
    const params = new URL(c.req.url).searchParams;
    if (!parsePriceQuery(params.get("pair"), params.get("toleranceBps"))) {
      return c.json(
        { error: `invalid query: pair must be one of ${SUPPORTED_PAIRS.join(", ")}; toleranceBps an integer 1-1000` },
        400,
      );
    }
    await next();
  });

  app.use(PRICE_ENDPOINT, async (c, next) => {
    await next();
    const receiptId = c.res.headers.get(RECEIPT_ID_HEADER);
    if (c.res.status !== 200 || !receiptId) return;
    try {
      const settlement = readSettlement(c.res, settlementReader);
      const priceAtomic = c.res.headers.get(PRICE_ATOMIC_HEADER);
      const buyerAccountId = settlement.payer ?? null;
      receipts.attachPayment(receiptId, {
        paymentTxId: settlement.transaction,
        buyerAccountId,
        priceAtomic,
        asset: config.usdcTokenId,
      });
      if (priceAtomic) {
        books.recordSaleRevenue({
          receiptId,
          pair: receipts.get(receiptId)?.query ?? "HBAR-USDC",
          buyerAccountId,
          priceAtomic,
          asset: config.usdcTokenId,
          paymentTxId: settlement.transaction,
        });
      }
    } catch {
      return;
    }
  });

  app.use(PRICE_ENDPOINT, x402Middleware);

  app.get(PRICE_ENDPOINT, async (c) => {
    const params = new URL(c.req.url).searchParams;
    const query = parsePriceQuery(params.get("pair"), params.get("toleranceBps"));
    if (!query) return c.json({ error: "invalid query" }, 400);

    let evaluation;
    try {
      evaluation = await quorum.getEvaluation(query.pair, query.toleranceBps);
    } catch (error) {
      if (error instanceof InsufficientSourcesError) {
        return c.json({ error: "no price sources available right now, you were not charged" }, 503);
      }
      throw error;
    }

    const receipt = await receipts.issuePriceReceipt(evaluation);
    books.linkReceiptCostGroups(receipt.id, evaluation.sources);
    if (receipt.hcs) {
      books.recordHcsAnswerFee({ receiptId: receipt.id, txId: receipt.hcs.transactionId, timestamp: receipt.createdAt });
    }
    const priceAtomic = await quoteAtomicFor({
      quoteQuorum,
      query,
      basePriceAtomic: books.getCurrentBasePriceAtomic(),
    });
    c.header(RECEIPT_ID_HEADER, receipt.id);
    c.header(PRICE_ATOMIC_HEADER, priceAtomic);
    return c.json({ ...receiptView(receipt), priceAtomic, asset: config.usdcTokenId });
  });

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
    return c.json({ count: list.length, receipts: list.map(receiptView) });
  });

  app.get("/v1/receipt/:id", (c) => {
    const receipt = receipts.get(c.req.param("id"));
    if (!receipt) return c.json({ error: "receipt not found" }, 404);
    return c.json({
      ...receiptView(receipt),
      payloadJson: receipt.payloadJson,
    });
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
