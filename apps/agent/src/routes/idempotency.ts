import type { Context, MiddlewareHandler } from "hono";
import type { IdempotencyStore } from "../storage/idempotency-db.js";

export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
export const IDEMPOTENCY_REPLAYED_HEADER = "Idempotency-Replayed";
export const DEFAULT_IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_KEY_LENGTH = 255;
const REPLAY_HEADERS = ["content-type", "payment-response", "x-vouch-receipt-id", "x-vouch-price-atomic", "x-vouch-network"];

const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function canonicalRequestFingerprint(c: Context): string {
  const url = new URL(c.req.url);
  const query = [...url.searchParams.entries()]
    .sort(([keyA, valueA], [keyB, valueB]) => compare(keyA, keyB) || compare(valueA, valueB))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return `${c.req.method.toUpperCase()} ${url.pathname}${query ? `?${query}` : ""}`;
}

function pickReplayHeaders(headers: Headers): Record<string, string> {
  const picked: Record<string, string> = {};
  for (const name of REPLAY_HEADERS) {
    const value = headers.get(name);
    if (value !== null) picked[name] = value;
  }
  return picked;
}

export function createIdempotencyMiddleware(
  store: IdempotencyStore,
  options: { ttlMs?: number; now?: () => number } = {},
): MiddlewareHandler {
  const ttlMs = options.ttlMs ?? DEFAULT_IDEMPOTENCY_TTL_MS;
  const now = options.now ?? Date.now;
  const inFlight = new Set<string>();

  return async (c, next) => {
    const rawKey = c.req.header(IDEMPOTENCY_KEY_HEADER)?.trim();
    if (!rawKey) return next();
    if (rawKey.length > MAX_KEY_LENGTH) {
      return c.json({ error: "Idempotency-Key must be at most 255 characters" }, 400);
    }
    const fingerprint = canonicalRequestFingerprint(c);
    const nowMs = now();

    const existing = store.get(rawKey, nowMs);
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        return c.json({ error: "Idempotency-Key was already used for a different request" }, 422);
      }
      return new Response(existing.body, {
        status: existing.status,
        headers: { ...existing.headers, [IDEMPOTENCY_REPLAYED_HEADER]: "true" },
      });
    }
    if (inFlight.has(rawKey)) {
      return c.json({ error: "a request with this Idempotency-Key is already in progress; retry shortly" }, 409);
    }

    inFlight.add(rawKey);
    try {
      await next();
      if (c.res.status >= 200 && c.res.status < 300) {
        const body = await c.res.text();
        store.set({
          key: rawKey,
          fingerprint,
          status: c.res.status,
          body,
          headers: pickReplayHeaders(c.res.headers),
          createdAt: new Date(nowMs).toISOString(),
          expiresAt: new Date(nowMs + ttlMs).toISOString(),
        });
        c.res = new Response(body, { status: c.res.status, headers: c.res.headers });
      }
    } finally {
      inFlight.delete(rawKey);
    }
  };
}
