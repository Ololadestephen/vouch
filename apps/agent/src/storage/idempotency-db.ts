import type { DatabaseSync } from "node:sqlite";
import { type SqliteSource, resolveSqlite } from "./sqlite.js";
import { parseJson } from "../util/json.js";

export type StoredIdempotencyRecord = {
  key: string;
  fingerprint: string;
  status: number;
  body: string;
  headers: Record<string, string>;
  createdAt: string;
  expiresAt: string;
};

const SCHEMA = `CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  fingerprint TEXT NOT NULL,
  status INTEGER NOT NULL,
  body TEXT NOT NULL,
  headers_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys(expires_at);`;

export class IdempotencyStore {
  private readonly db: DatabaseSync;

  constructor(source: SqliteSource) {
    this.db = resolveSqlite(source);
    this.db.exec(SCHEMA);
  }

  get(key: string, nowMs = Date.now()): StoredIdempotencyRecord | undefined {
    const row = this.db.prepare("SELECT * FROM idempotency_keys WHERE key = ?").get(key);
    if (!row) return undefined;
    if (Date.parse(String(row.expires_at)) <= nowMs) {
      this.db.prepare("DELETE FROM idempotency_keys WHERE key = ?").run(key);
      return undefined;
    }
    return {
      key: String(row.key),
      fingerprint: String(row.fingerprint),
      status: Number(row.status),
      body: String(row.body),
      headers: parseJson(String(row.headers_json)) as Record<string, string>,
      createdAt: String(row.created_at),
      expiresAt: String(row.expires_at),
    };
  }

  set(record: StoredIdempotencyRecord): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO idempotency_keys (key, fingerprint, status, body, headers_json, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(record.key, record.fingerprint, record.status, record.body, JSON.stringify(record.headers), record.createdAt, record.expiresAt);
  }

  pruneExpired(nowMs = Date.now()): number {
    const result = this.db.prepare("DELETE FROM idempotency_keys WHERE expires_at <= ?").run(new Date(nowMs).toISOString());
    return Number(result.changes);
  }
}
