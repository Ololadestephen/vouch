import { beforeEach, describe, expect, it } from "vitest";
import { ReceiptsStore, type StoredReceipt } from "./receipts-db.js";

const receipt = (id: string, overrides: Partial<StoredReceipt> = {}): StoredReceipt => ({
  id,
  endpoint: "/v1/price",
  query: "HBAR-USDC",
  status: "AGREED",
  price: 0.1,
  payloadJson: "{}",
  payloadHash: "0xhash",
  signature: "0xsig",
  signerAddress: "0xsigner",
  chain: "hedera:testnet",
  hcs: { topicId: "0.0.1", sequenceNumber: 7, transactionId: "0.0.2@1.2" },
  payment: null,
  createdAt: `2026-12-04T00:00:0${id}.000Z`,
  ...overrides,
});

describe("ReceiptsStore", () => {
  let store: ReceiptsStore;
  beforeEach(() => {
    store = new ReceiptsStore(":memory:");
  });

  it("inserts and reads back a receipt", () => {
    store.insert(receipt("1"));
    expect(store.getById("1")).toEqual(receipt("1"));
    expect(store.getById("missing")).toBeUndefined();
  });

  it("attaches payment details", () => {
    store.insert(receipt("1"));
    const payment = { paymentTxId: "0.0.3@9.9", buyerAccountId: "0.0.5", priceAtomic: "1000", asset: "0.0.429274" };
    store.attachPayment("1", payment);
    expect(store.getById("1")?.payment).toEqual(payment);
  });

  it("filters by status, buyer, endpoint and limit, newest first", () => {
    store.insert(receipt("1"));
    store.insert(receipt("2", { status: "DISPUTED" }));
    store.insert(receipt("3", { endpoint: "/v1/signal" }));
    store.attachPayment("1", { paymentTxId: "t", buyerAccountId: "0.0.5", priceAtomic: "1", asset: "a" });

    expect(store.list().map((r) => r.id)).toEqual(["3", "2", "1"]);
    expect(store.list({ status: "DISPUTED" }).map((r) => r.id)).toEqual(["2"]);
    expect(store.list({ buyer: "0.0.5" }).map((r) => r.id)).toEqual(["1"]);
    expect(store.list({ endpoint: "/v1/signal" }).map((r) => r.id)).toEqual(["3"]);
    expect(store.list({ limit: 2 })).toHaveLength(2);
  });
});
