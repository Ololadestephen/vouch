import type { DatabaseSync } from "node:sqlite";
import { type ReceiptHcs } from "./receipts-db.js";
import { type SqliteSource, resolveSqlite } from "./sqlite.js";

export type LedgerEventType = "revenue" | "cost" | "fee";

export type NewLedgerEvent = {
  timestamp: string;
  type: LedgerEventType;
  category: string;
  counterparty: string;
  isBuilder: boolean;
  amountUsd: number;
  amountAtomic: string;
  asset: string;
  memo: string;
  receiptId?: string | null;
  costGroupId?: string | null;
  txId?: string | null;
};

export type LedgerEvent = Required<NewLedgerEvent> & { id: number; hcs: ReceiptHcs | null };

export type NewPriceChange = {
  previousPriceAtomic: string;
  newPriceAtomic: string;
  runwayDays: number | null;
  reason: string;
  createdAt: string;
};

export type PriceChangeRecord = NewPriceChange & { id: number };

type Row = Record<string, string | number | null>;

const DEFAULT_PRICE_CHANGES = 5;
const DEFAULT_UNBATCHED = 100;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS ledger_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  counterparty TEXT NOT NULL,
  is_builder INTEGER NOT NULL,
  amount_usd REAL NOT NULL,
  amount_atomic TEXT NOT NULL,
  asset TEXT NOT NULL,
  memo TEXT NOT NULL,
  receipt_id TEXT,
  cost_group_id TEXT,
  tx_id TEXT,
  hcs_topic_id TEXT,
  hcs_sequence_number INTEGER,
  hcs_transaction_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_ledger_unbatched ON ledger_events(hcs_sequence_number);
CREATE INDEX IF NOT EXISTS idx_ledger_receipt ON ledger_events(receipt_id);
CREATE TABLE IF NOT EXISTS price_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  previous_price_atomic TEXT NOT NULL,
  new_price_atomic TEXT NOT NULL,
  runway_days REAL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS receipt_cost_links (
  receipt_id TEXT NOT NULL,
  cost_group_id TEXT NOT NULL,
  PRIMARY KEY (receipt_id, cost_group_id)
);`;

const optionalString = (value: string | number | null | undefined): string | null =>
  value === null || value === undefined ? null : String(value);

function toEvent(row: Row): LedgerEvent {
  return {
    id: Number(row.id),
    timestamp: String(row.timestamp),
    type: row.type as LedgerEventType,
    category: String(row.category),
    counterparty: String(row.counterparty),
    isBuilder: row.is_builder === 1,
    amountUsd: Number(row.amount_usd),
    amountAtomic: String(row.amount_atomic),
    asset: String(row.asset),
    memo: String(row.memo),
    receiptId: optionalString(row.receipt_id),
    costGroupId: optionalString(row.cost_group_id),
    txId: optionalString(row.tx_id),
    hcs:
      row.hcs_topic_id === null
        ? null
        : {
            topicId: String(row.hcs_topic_id),
            sequenceNumber: Number(row.hcs_sequence_number),
            transactionId: String(row.hcs_transaction_id),
          },
  };
}

function toPriceChange(row: Row): PriceChangeRecord {
  return {
    id: Number(row.id),
    previousPriceAtomic: String(row.previous_price_atomic),
    newPriceAtomic: String(row.new_price_atomic),
    runwayDays: row.runway_days === null ? null : Number(row.runway_days),
    reason: String(row.reason),
    createdAt: String(row.created_at),
  };
}

export class LedgerStore {
  private readonly db: DatabaseSync;

  constructor(source: SqliteSource) {
    this.db = resolveSqlite(source);
    this.db.exec(SCHEMA);
  }

  recordEvent(input: NewLedgerEvent): LedgerEvent {
    const result = this.db
      .prepare(
        `INSERT INTO ledger_events (timestamp, type, category, counterparty, is_builder, amount_usd,
          amount_atomic, asset, memo, receipt_id, cost_group_id, tx_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.timestamp,
        input.type,
        input.category,
        input.counterparty,
        input.isBuilder ? 1 : 0,
        input.amountUsd,
        input.amountAtomic,
        input.asset,
        input.memo,
        input.receiptId ?? null,
        input.costGroupId ?? null,
        input.txId ?? null,
      );
    return {
      ...input,
      receiptId: input.receiptId ?? null,
      costGroupId: input.costGroupId ?? null,
      txId: input.txId ?? null,
      id: Number(result.lastInsertRowid),
      hcs: null,
    };
  }

  linkReceiptCostGroup(receiptId: string, costGroupId: string): void {
    this.db
      .prepare("INSERT OR IGNORE INTO receipt_cost_links (receipt_id, cost_group_id) VALUES (?, ?)")
      .run(receiptId, costGroupId);
  }

  listEvents(limit?: number): LedgerEvent[] {
    const rows = this.db
      .prepare(`SELECT * FROM ledger_events ORDER BY id DESC${limit === undefined ? "" : " LIMIT ?"}`)
      .all(...(limit === undefined ? [] : [limit])) as Row[];
    return rows.map(toEvent);
  }

  listAllChronological(): LedgerEvent[] {
    return (this.db.prepare("SELECT * FROM ledger_events ORDER BY id ASC").all() as Row[]).map(toEvent);
  }

  listUnbatchedEvents(limit = DEFAULT_UNBATCHED): LedgerEvent[] {
    const rows = this.db
      .prepare("SELECT * FROM ledger_events WHERE hcs_sequence_number IS NULL ORDER BY id ASC LIMIT ?")
      .all(limit) as Row[];
    return rows.map(toEvent);
  }

  markBatched(eventIds: number[], hcs: ReceiptHcs): void {
    const update = this.db.prepare(
      "UPDATE ledger_events SET hcs_topic_id = ?, hcs_sequence_number = ?, hcs_transaction_id = ? WHERE id = ?",
    );
    for (const id of eventIds) update.run(hcs.topicId, hcs.sequenceNumber, hcs.transactionId, id);
  }

  recordPriceChange(input: NewPriceChange): PriceChangeRecord {
    const result = this.db
      .prepare(
        "INSERT INTO price_changes (previous_price_atomic, new_price_atomic, runway_days, reason, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .run(input.previousPriceAtomic, input.newPriceAtomic, input.runwayDays, input.reason, input.createdAt);
    return { ...input, id: Number(result.lastInsertRowid) };
  }

  listPriceChanges(limit = DEFAULT_PRICE_CHANGES): PriceChangeRecord[] {
    const rows = this.db.prepare("SELECT * FROM price_changes ORDER BY id DESC LIMIT ?").all(limit) as Row[];
    return rows.map(toPriceChange);
  }

  getLatestPriceAtomic(): string | undefined {
    return this.listPriceChanges(1)[0]?.newPriceAtomic;
  }

  getReceiptCostGroups(): Map<string, string[]> {
    const rows = this.db
      .prepare("SELECT receipt_id, cost_group_id FROM receipt_cost_links ORDER BY rowid")
      .all() as Row[];
    const groups = new Map<string, string[]>();
    for (const row of rows) {
      const receiptId = String(row.receipt_id);
      groups.set(receiptId, [...(groups.get(receiptId) ?? []), String(row.cost_group_id)]);
    }
    return groups;
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}
