import type { DatabaseSync } from "node:sqlite";
import { type SqliteSource, resolveSqlite } from "./sqlite.js";

export type TachiEventKind = "charge" | "cap_rejected";

export type TachiEventInput = {
  timestamp: string;
  kind: TachiEventKind;
  endpoint: string;
  query: string;
  challengeId: string | null;
  buyerAddress: string;
  amountAtomic: string;
  receiptHash: string | null;
  txHash: string | null;
  reason: string | null;
};

export type TachiEvent = TachiEventInput & { id: number };

export type TachiSummary = {
  totalChargesCount: number;
  totalTestTokensAtomic: string;
  capRejectionsCount: number;
  uniqueBuyers: number;
};

type Row = Record<string, unknown>;

const SCHEMA = `CREATE TABLE IF NOT EXISTS tachi_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  kind TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  query TEXT NOT NULL,
  challenge_id TEXT,
  buyer_address TEXT NOT NULL,
  amount_atomic TEXT NOT NULL,
  receipt_hash TEXT,
  tx_hash TEXT UNIQUE,
  reason TEXT
);
CREATE INDEX IF NOT EXISTS idx_tachi_challenge ON tachi_events(challenge_id);`;

const nullable = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

function toEvent(row: Row): TachiEvent {
  return {
    id: Number(row.id),
    timestamp: String(row.timestamp),
    kind: String(row.kind) as TachiEventKind,
    endpoint: String(row.endpoint),
    query: String(row.query),
    challengeId: nullable(row.challenge_id),
    buyerAddress: String(row.buyer_address),
    amountAtomic: String(row.amount_atomic),
    receiptHash: nullable(row.receipt_hash),
    txHash: nullable(row.tx_hash),
    reason: nullable(row.reason),
  };
}

export class TachiStore {
  private readonly db: DatabaseSync;

  constructor(source: SqliteSource) {
    this.db = resolveSqlite(source);
    this.db.exec(SCHEMA);
  }

  recordEvent(event: TachiEventInput): TachiEvent {
    const result = this.db
      .prepare(
        `INSERT INTO tachi_events (timestamp, kind, endpoint, query, challenge_id, buyer_address, amount_atomic,
          receipt_hash, tx_hash, reason) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.timestamp,
        event.kind,
        event.endpoint,
        event.query,
        event.challengeId,
        event.buyerAddress,
        event.amountAtomic,
        event.receiptHash,
        event.txHash,
        event.reason,
      );
    return { ...event, id: Number(result.lastInsertRowid) };
  }

  hasTxOrChallenge(txHash: string, challengeId: string): boolean {
    const row = this.db
      .prepare("SELECT 1 AS found FROM tachi_events WHERE kind = 'charge' AND (tx_hash = ? OR challenge_id = ?) LIMIT 1")
      .get(txHash, challengeId);
    return row !== undefined;
  }

  list(limit = 100): TachiEvent[] {
    return this.db.prepare("SELECT * FROM tachi_events ORDER BY id DESC LIMIT ?").all(limit).map(toEvent);
  }

  summary(): TachiSummary {
    const charges = this.db.prepare("SELECT buyer_address, amount_atomic FROM tachi_events WHERE kind = 'charge'").all();
    const rejections = this.db.prepare("SELECT COUNT(*) AS n FROM tachi_events WHERE kind = 'cap_rejected'").get();
    const total = charges.reduce((sum, row) => sum + BigInt(String(row.amount_atomic)), 0n);
    return {
      totalChargesCount: charges.length,
      totalTestTokensAtomic: total.toString(),
      capRejectionsCount: Number(rejections?.n ?? 0),
      uniqueBuyers: new Set(charges.map((row) => String(row.buyer_address).toLowerCase())).size,
    };
  }

  close(): void {
    this.db.close();
  }
}
