import { TachiClient } from "@tachibtc/tachi-sdk-ts";
import { type Hex, decodeFunctionResult, encodeFunctionData } from "viem";
import { BILLING_ABI } from "../chains/tachi/abi.js";
import { simulateTachiCall, verifyCallPaidOnTachi } from "../chains/tachi/client.js";
import type { TachiRouteDeps } from "../chains/tachi/middleware.js";
import type { AgentConfig } from "../config.js";
import type { AnswerSigner } from "../signing/signer.js";
import { TachiStore } from "../storage/tachi-db.js";
import type { SqliteSource } from "../storage/sqlite.js";

export function createTachiWiring(config: AgentConfig, db: SqliteSource, signer: AnswerSigner): TachiRouteDeps {
  const client = new TachiClient({ baseUrl: config.tachiRpcUrl });
  const billing = config.tachiBillingAddress;
  return {
    config,
    store: new TachiStore(db),
    signer,
    verifyPayment: (input) => verifyCallPaidOnTachi(client, input),
    readRemainingCap: billing
      ? async (buyer) => {
          const data = encodeFunctionData({ abi: BILLING_ABI, functionName: "remainingDailyCap", args: [buyer as Hex] });
          const result = await simulateTachiCall(client, buyer, billing, data);
          if (result.status !== 1 || !result.return_data) return null;
          return decodeFunctionResult({ abi: BILLING_ABI, functionName: "remainingDailyCap", data: result.return_data as Hex });
        }
      : undefined,
  };
}
