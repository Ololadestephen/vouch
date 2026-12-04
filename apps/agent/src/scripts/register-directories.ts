import { PrivateKey } from "@hiero-ledger/sdk";
import { ENV_PATH, loadConfig } from "../config.js";
import { readEnvFile, updateEnvFile } from "./env-file.js";

const HOL_API = "https://hol.org/registry/api/v1";
const AGENTBAZAAR_API = "https://agentbazaar.app/api/v1";
const CAPABILITIES = ["market.price_quorum", "market.news_signal"];
const DESCRIPTION =
  "Vouch sells checked market data to other agents: multi-source price quorum and news sentiment signals, paid over x402 on Hedera, with signed HCS receipts and public books.";

type Json = Record<string, any>;

type HolClient = {
  authenticateWithLedgerCredentials(options: Json): Promise<unknown>;
  getRegistrationQuote(payload: Json): Promise<{
    requiredCredits: number;
    availableCredits?: number | null;
    shortfallCredits?: number | null;
    estimatedHbar?: number | null;
  }>;
  registerAgent(payload: Json): Promise<Json>;
  updateAgent(uaid: string, payload: Json): Promise<Json>;
  waitForRegistrationCompletion(attemptId: string, options: Json): Promise<{ status: string }>;
};

type HolSdk = { RegistryBrokerClient: new (options: { baseUrl: string }) => HolClient };

// The SDK's type declarations use extensionless re-exports that NodeNext cannot resolve, so it is loaded untyped.
const loadHolSdk = async (): Promise<HolSdk> => (await import("@hashgraphonline/standards-sdk")) as unknown as HolSdk;

async function checkBazaar(blocky402Url: string, base: string): Promise<void> {
  const body = (await (await fetch(`${blocky402Url}/discovery/resources?limit=50`)).json()) as { items: { resource: string }[] };
  for (const path of ["/v1/price", "/v1/signal"]) {
    const listed = body.items.some((item) => item.resource === `${base}${path}`);
    console.log(`Blocky402 Bazaar ${base}${path}: ${listed ? "listed" : "not listed (settle one paid call)"}`);
  }
}

async function registerAgentBazaar(accountId: string, existing: Record<string, string>): Promise<void> {
  if (existing.AGENTBAZAAR_AGENT_ID) {
    console.log(`AgentBazaar: already registered as ${existing.AGENTBAZAAR_AGENT_ID} (the API only edits spend policy and webhooks, so the listing has no URL to update)`);
    return;
  }
  const response = await fetch(`${AGENTBAZAAR_API}/agents/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Vouch", walletAccountId: accountId, capabilities: CAPABILITIES, description: DESCRIPTION }),
  });
  const body = (await response.json()) as Json;
  if (!response.ok || !body.agentId) {
    console.log(`AgentBazaar: registration failed with HTTP ${response.status}: ${JSON.stringify(body.error ?? body.message ?? "unknown").slice(0, 200)}`);
    return;
  }
  updateEnvFile(ENV_PATH, {
    AGENTBAZAAR_AGENT_ID: String(body.agentId),
    ...(body.apiKey ? { AGENTBAZAAR_API_KEY: String(body.apiKey) } : {}),
  });
  console.log(`AgentBazaar: registered agent ${body.agentId} (wallet ${body.walletAccountId ?? accountId}); id saved to .env`);
}

async function registerHol(
  config: ReturnType<typeof loadConfig>,
  existing: Record<string, string>,
): Promise<void> {
  const { agentAccountId, agentPrivateKey, publicBaseUrl } = config;
  if (!agentAccountId || !agentPrivateKey) throw new Error("agent account and key are required");
  const { RegistryBrokerClient } = await loadHolSdk();
  const client = new RegistryBrokerClient({ baseUrl: HOL_API });
  await client.authenticateWithLedgerCredentials({
    accountId: agentAccountId,
    network: "hedera:testnet",
    hederaPrivateKey: PrivateKey.fromStringECDSA(agentPrivateKey).toStringDer(),
    label: "Vouch registration",
  });
  const payload = {
    profile: {
      version: "1.0",
      type: 1,
      display_name: "Vouch",
      alias: "vouch",
      bio: DESCRIPTION,
      base_account: agentAccountId,
      socials: [{ platform: "website" as const, handle: publicBaseUrl }],
      aiAgent: { type: 1, capabilities: [6, 15], model: "multi-source-quorum", creator: "Vouch" },
    },
    communicationProtocol: "a2a",
    registry: "hashgraph-online",
    // HOL rejects *.fly.dev as an endpoint ("safe public http(s) URL"), so the A2A card URL travels in metadata.
    metadata: {
      agentCardUrl: `${publicBaseUrl}/.well-known/agent.json`,
      provider: "vouch",
      category: "market-data",
      publicUrl: publicBaseUrl,
      payments: { x402: { network: "hedera:testnet", asset: config.usdcTokenId, payTo: agentAccountId, facilitator: config.blocky402Url } },
    },
  };
  const quote = await client.getRegistrationQuote(payload);
  console.log(`HOL quote: requiredCredits=${quote.requiredCredits} availableCredits=${quote.availableCredits ?? "n/a"} shortfall=${quote.shortfallCredits ?? "n/a"} estimatedHbar=${quote.estimatedHbar ?? "n/a"}`);
  if ((quote.shortfallCredits ?? 0) > 0) {
    console.log("HOL Registry Broker: registration needs paid credits; skipped (nothing was spent)");
    return;
  }
  if (existing.HOL_UAID) {
    const updated = await client.updateAgent(existing.HOL_UAID, payload);
    console.log(`HOL Registry Broker: updated ${existing.HOL_UAID} (success=${String(updated.success)}, status=${String(updated.status ?? "n/a")})`);
    return;
  }
  let result = await client.registerAgent(payload);
  if (result.success !== true && result.attemptId) {
    const progress = await client.waitForRegistrationCompletion(String(result.attemptId), { timeoutMs: 120_000 });
    console.log(`HOL registration progress: ${progress.status}`);
    result = await client.registerAgent(payload);
  }
  if (result.success !== true || typeof result.uaid !== "string") {
    console.log(`HOL Registry Broker: registration not complete (status ${result.status ?? "unknown"})`);
    return;
  }
  updateEnvFile(ENV_PATH, { HOL_UAID: result.uaid });
  console.log(`HOL Registry Broker: registered, UAID ${result.uaid}; saved to .env`);
}

async function attempt(label: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    const { status, body } = error as { status?: number; body?: unknown };
    const detail = status === undefined ? "" : ` (HTTP ${status}: ${JSON.stringify(body ?? "").slice(0, 200)})`;
    console.log(`${label}: ${error instanceof Error ? error.message : String(error)}${detail}`.slice(0, 500));
  }
}

const config = loadConfig();
const existing = readEnvFile(ENV_PATH);
if (!config.agentAccountId) throw new Error("Run `pnpm bootstrap:hedera` first");
const accountId = config.agentAccountId;

await attempt("Blocky402 Bazaar", () => checkBazaar(config.blocky402Url, config.publicBaseUrl));
await attempt("AgentBazaar", () => registerAgentBazaar(accountId, existing));
await attempt("HOL Registry Broker", () => registerHol(config, existing));
