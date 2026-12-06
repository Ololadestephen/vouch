import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono, type MiddlewareHandler } from "hono";
import { describe, expect, it } from "vitest";
import { IdempotencyStore } from "../storage/idempotency-db.js";
import { PAYMENT_SETTLEMENT, build, get } from "../test-support/app-fixture.js";
import { createIdempotencyMiddleware } from "./idempotency.js";

const KEY = "Idempotency-Key";
const PAY = "PAYMENT-SIGNATURE";

function countingPayment(options: { failFirst?: boolean; gate?: Promise<void> } = {}) {
  const state = { calls: 0 };
  const middleware: MiddlewareHandler = async (c, next) => {
    state.calls += 1;
    if (!c.req.header(PAY)) return c.json({ error: "payment required" }, 402);
    if (options.failFirst && state.calls === 1) return c.json({ error: "upstream down" }, 503);
    if (options.gate) await options.gate;
    await next();
    c.header("PAYMENT-RESPONSE", PAYMENT_SETTLEMENT);
  };
  return { state, middleware };
}

const call = (app: ReturnType<typeof build>["app"], path: string, headers: Record<string, string>) => app.request(path, { headers });
const paidCount = async (app: ReturnType<typeof build>["app"]) => (await get(app, "/v1/books")).body.summary.paidCallsTotal;
const PRICE = "/v1/price?pair=HBAR-USDC";

describe("Idempotency-Key", () => {
  it("does not cache an unpaid 402 and lets a paid call with the same key settle", async () => {
    const { state, middleware } = countingPayment();
    const { app } = build({ middleware });
    expect((await call(app, PRICE, { [KEY]: "k1" })).status).toBe(402);
    const paid = await call(app, PRICE, { [KEY]: "k1", [PAY]: "sig-1" });
    expect(paid.status).toBe(200);
    expect(paid.headers.get("Idempotency-Replayed")).toBeNull();
    expect(state.calls).toBe(2);
  });

  it("replays a paid 200 without a payment header and charges only once", async () => {
    const { state, middleware } = countingPayment();
    const { app } = build({ middleware });
    const first = await call(app, PRICE, { [KEY]: "k2", [PAY]: "sig-1" });
    const firstBody = await first.json();
    const replay = await call(app, PRICE, { [KEY]: "k2" });
    expect(replay.status).toBe(200);
    expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
    expect((await replay.json()).receiptId).toBe(firstBody.receiptId);
    expect(replay.headers.get("X-Vouch-Receipt-Id")).toBe(firstBody.receiptId);
    expect(state.calls).toBe(1);
    expect(await paidCount(app)).toBe(1);
  });

  it("replays even when the retry carries a fresh payment signature", async () => {
    const { state, middleware } = countingPayment();
    const { app } = build({ middleware });
    const first = await (await call(app, PRICE, { [KEY]: "k3", [PAY]: "sig-1" })).json();
    const replay = await call(app, PRICE, { [KEY]: "k3", [PAY]: "sig-2" });
    expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
    expect((await replay.json()).receiptId).toBe(first.receiptId);
    expect(state.calls).toBe(1);
    expect(await paidCount(app)).toBe(1);
  });

  it("rejects the same key for a different request with 422", async () => {
    const { state, middleware } = countingPayment();
    const { app } = build({ middleware });
    await call(app, PRICE, { [KEY]: "k4", [PAY]: "sig-1" });
    const other = await call(app, "/v1/price?pair=BTC-USD", { [KEY]: "k4", [PAY]: "sig-2" });
    expect(other.status).toBe(422);
    expect(state.calls).toBe(1);
  });

  it("treats reordered query parameters as the same request", async () => {
    const { state, middleware } = countingPayment();
    const { app } = build({ middleware });
    const first = await (await call(app, "/v1/price?pair=HBAR-USDC&toleranceBps=50", { [KEY]: "k5", [PAY]: "sig-1" })).json();
    const replay = await call(app, "/v1/price?toleranceBps=50&pair=HBAR-USDC", { [KEY]: "k5" });
    expect(replay.status).toBe(200);
    expect(replay.headers.get("Idempotency-Replayed")).toBe("true");
    expect((await replay.json()).receiptId).toBe(first.receiptId);
    expect(state.calls).toBe(1);
  });

  it("returns 409 for a concurrent request with the same key", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { state, middleware } = countingPayment({ gate });
    const { app } = build({ middleware });
    const first = call(app, PRICE, { [KEY]: "k6", [PAY]: "sig-1" });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = await call(app, PRICE, { [KEY]: "k6", [PAY]: "sig-2" });
    expect(second.status).toBe(409);
    expect(state.calls).toBe(1);
    release();
    expect((await first).status).toBe(200);
    expect(await paidCount(app)).toBe(1);
  });

  it("does not cache a 503 so the retry with the same key succeeds", async () => {
    const { middleware } = countingPayment({ failFirst: true });
    const { app } = build({ middleware });
    expect((await call(app, PRICE, { [KEY]: "k7", [PAY]: "sig-1" })).status).toBe(503);
    const retry = await call(app, PRICE, { [KEY]: "k7", [PAY]: "sig-1" });
    expect(retry.status).toBe(200);
    expect(retry.headers.get("Idempotency-Replayed")).toBeNull();
  });

  it("rejects keys longer than 255 characters", async () => {
    const { app } = build({ middleware: countingPayment().middleware });
    expect((await call(app, PRICE, { [KEY]: "x".repeat(256), [PAY]: "sig" })).status).toBe(400);
  });
});

describe("IdempotencyStore persistence and expiry", () => {
  const record = (key: string, expiresAt: string) => ({
    key,
    fingerprint: "GET /v1/price?pair=HBAR-USDC",
    status: 200,
    body: '{"ok":true}',
    headers: { "content-type": "application/json" },
    createdAt: "2026-12-05T10:00:00.000Z",
    expiresAt,
  });

  it("survives reopening the SQLite file and expires by TTL", () => {
    const dir = mkdtempSync(join(tmpdir(), "idem-"));
    const file = join(dir, "idem.sqlite");
    try {
      const first = new IdempotencyStore(file);
      first.set(record("persisted", "2026-12-06T10:00:00.000Z"));
      first.set(record("short", "2026-12-05T10:00:01.000Z"));
      const reopened = new IdempotencyStore(file);
      const nowMs = Date.parse("2026-12-05T10:30:00.000Z");
      expect(reopened.get("persisted", nowMs)).toMatchObject({ status: 200, body: '{"ok":true}' });
      expect(reopened.get("short", nowMs)).toBeUndefined();
      expect(reopened.get("short", Date.parse("2026-12-05T10:00:00.500Z"))).toBeUndefined();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("does not replay an expired row through the middleware and prunes expired rows", async () => {
    const store = new IdempotencyStore(":memory:");
    let clock = Date.parse("2026-12-05T10:00:00.000Z");
    const app = new Hono();
    let runs = 0;
    app.use("/x", createIdempotencyMiddleware(store, { ttlMs: 1000, now: () => clock }));
    app.get("/x", (c) => c.json({ run: ++runs }));
    const headers = { [KEY]: "ttl" };
    expect((await app.request("/x", { headers })).headers.get("Idempotency-Replayed")).toBeNull();
    expect((await app.request("/x", { headers })).headers.get("Idempotency-Replayed")).toBe("true");
    clock += 2000;
    const fresh = await app.request("/x", { headers });
    expect(fresh.headers.get("Idempotency-Replayed")).toBeNull();
    expect((await fresh.json()).run).toBe(2);
    clock += 5000;
    expect(store.pruneExpired(clock)).toBe(1);
  });
});
