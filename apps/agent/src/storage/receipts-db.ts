import type { DatabaseSync } from "node:sqlite";
import type { QuorumStatus } from "../quorum/types.js";
import { type SqliteSource, resolveSqlite } from "./sqlite.js";

export type ReceiptHcs = { topicId: string; sequenceNumber: number; transactionId: string };

export type ReceiptPayment = {
  paymentTxId: string;
  buyerAccountId: string | null;
  priceAtomic: string | null;
  asset: string | null;
};

export type StoredReceipt = {
  id: string;
  endpoint: string;
  query: string;
  status: QuorumStatus;
  price: number;
  payloadJson: string;
  payloadHash: string;
  signature: string;
  signerAddress: string;
  chain: string;
  hcs: ReceiptHcs | null;
  payment: ReceiptPayment | null;
  createdAt: string;
};

export type ReceiptFilter = { endpoint?: string; status?: QuorumStatus; buyer?: string; limit?: number };

type Row = Record<string, string | number | null>;

const DEFAULT_LIMIT = 50;

const SCHEMA = `CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  query TEXT NOT NULL,
  status TEXT NOT NULL,
  price REAL NOT NULL,
  payload_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  signature TEXT NOT NULL,
  signer_address TEXT NOT NULL,
  chain TEXT NOT NULL,
  hcs_topic_id TEXT,
  hcs_sequence_number INTEGER,
  hcs_transaction_id TEXT,
  payment_tx_id TEXT,
  buyer_account_id TEXT,
  price_atomic TEXT,
  asset TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_receipts_created ON receipts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_buyer ON receipts(buyer_account_id);`;

function toReceipt(row: Row): StoredReceipt {
  const hcs: ReceiptHcs | null =
    row.hcs_topic_id === null
      ? null
      : {
          topicId: String(row.hcs_topic_id),
          sequenceNumber: Number(row.hcs_sequence_number),
          transactionId: String(row.hcs_transaction_id),
        };
  const payment: ReceiptPayment | null =
    row.payment_tx_id === null
      ? null
      : {
          paymentTxId: String(row.payment_tx_id),
          buyerAccountId: row.buyer_account_id === null ? null : String(row.buyer_account_id),
          priceAtomic: row.price_atomic === null ? null : String(row.price_atomic),
          asset: row.asset === null ? null : String(row.asset),
        };
  return {
    id: String(row.id),
    endpoint: String(row.endpoint),
    query: String(row.query),
    status: row.status as QuorumStatus,
    price: Number(row.price),
    payloadJson: String(row.payload_json),
    payloadHash: String(row.payload_hash),
    signature: String(row.signature),
    signerAddress: String(row.signer_address),
    chain: String(row.chain),
    hcs,
    payment,
    createdAt: String(row.created_at),
  };
}

export class ReceiptsStore {
  private readonly db: DatabaseSync;

  constructor(source: SqliteSource) {
    this.db = resolveSqlite(source);
    this.db.exec(SCHEMA);
  }

  insert(record: StoredReceipt): void {
    this.db
      .prepare(
        `INSERT INTO receipts (id, endpoint, query, status, price, payload_json, payload_hash, signature,
          signer_address, chain, hcs_topic_id, hcs_sequence_number, hcs_transaction_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.endpoint,
        record.query,
        record.status,
        record.price,
        record.payloadJson,
        record.payloadHash,
        record.signature,
        record.signerAddress,
        record.chain,
        record.hcs?.topicId ?? null,
        record.hcs?.sequenceNumber ?? null,
        record.hcs?.transactionId ?? null,
        record.createdAt,
      );
  }

  attachPayment(receiptId: string, payment: ReceiptPayment): void {
    this.db
      .prepare(
        "UPDATE receipts SET payment_tx_id = ?, buyer_account_id = ?, price_atomic = ?, asset = ? WHERE id = ?",
      )
      .run(payment.paymentTxId, payment.buyerAccountId, payment.priceAtomic, payment.asset, receiptId);
  }

  getById(id: string): StoredReceipt | undefined {
    const row = this.db.prepare("SELECT * FROM receipts WHERE id = ?").get(id) as Row | undefined;
    return row ? toReceipt(row) : undefined;
  }

  list(filter: ReceiptFilter = {}): StoredReceipt[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];
    if (filter.endpoint) {
      clauses.push("endpoint = ?");
      params.push(filter.endpoint);
    }
    if (filter.status) {
      clauses.push("status = ?");
      params.push(filter.status);
    }
    if (filter.buyer) {
      clauses.push("buyer_account_id = ?");
      params.push(filter.buyer);
    }
    const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const rows = this.db
      .prepare(`SELECT * FROM receipts ${where} ORDER BY created_at DESC, rowid DESC LIMIT ?`)
      .all(...params, filter.limit ?? DEFAULT_LIMIT) as Row[];
    return rows.map(toReceipt);
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}
