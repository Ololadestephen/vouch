"use client";

import { useState } from "react";
import { CopyButton } from "./CopyButton";
import { Sk } from "./Skeleton";

type Accept = { network: string; amount: string; asset: string; payTo: string; feePayer?: string };
type Probe = { status: number; accepts?: Accept[]; bazaar: boolean; error?: string };

const describeAccept = (accept: Accept): string =>
  `${accept.network} · ${accept.amount} atomic (USDC ${accept.asset})\n  payTo ${accept.payTo} · feePayer ${accept.feePayer}`;

const TARGETS = [
  { id: "HBAR-USDC", label: "price HBAR-USDC", path: "/v1/price?pair=HBAR-USDC" },
  { id: "BTC-USD", label: "price BTC-USD", path: "/v1/price?pair=BTC-USD" },
  { id: "signal", label: "signal HBAR", path: "/v1/signal?asset=HBAR" },
];

const SDK = `import { createVouchClient } from "@vouch/client";
const vouch = createVouchClient({ accountId: process.env.HEDERA_ACCOUNT_ID!, privateKey: process.env.HEDERA_PRIVATE_KEY! });
const quote = await vouch.price("HBAR-USDC"); // 402 -> Hedera USDC settlement -> signed HCS-anchored answer`;

const MCP = `{
  "mcpServers": {
    "vouch": {
      "command": "node",
      "args": ["/absolute/path/to/Vouch/packages/client/dist/mcp-bin.js"],
      "env": { "HEDERA_ACCOUNT_ID": "0.0.x", "HEDERA_PRIVATE_KEY": "<hex ECDSA key>" }
    }
  }
}`;

export function TryItCard({ agentUrl }: { agentUrl: string }) {
  const [tab, setTab] = useState<"sdk" | "curl" | "mcp">("sdk");
  const [target, setTarget] = useState(TARGETS[0]);
  const [probe, setProbe] = useState<Probe | null>(null);
  const [loading, setLoading] = useState(false);

  const snippets = { sdk: SDK, curl: `curl -i "${agentUrl}${target?.path ?? ""}"`, mcp: MCP };

  async function run() {
    setLoading(true);
    try {
      const response = await fetch(`${agentUrl}${target?.path ?? ""}`);
      const header = response.headers.get("PAYMENT-REQUIRED");
      if (!header) {
        setProbe({ status: response.status, bazaar: false, error: "No PAYMENT-REQUIRED header on this response" });
        return;
      }
      const decoded = JSON.parse(atob(header)) as {
        accepts: { network: string; amount: string; asset: string; payTo: string; extra?: { feePayer?: string } }[];
        extensions?: Record<string, unknown>;
      };
      setProbe({
        status: response.status,
        accepts: decoded.accepts.map(({ extra, ...accept }) => ({ ...accept, feePayer: extra?.feePayer })),
        bazaar: decoded.extensions !== undefined && "bazaar" in decoded.extensions,
      });
    } catch (error) {
      setProbe({ status: 0, bazaar: false, error: error instanceof Error ? error.message : String(error) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="card">
      <h2>Try it</h2>
      <div className="tabs" role="tablist">
        {(["sdk", "curl", "mcp"] as const).map((id) => (
          <button key={id} type="button" className={tab === id ? "active" : undefined} onClick={() => setTab(id)}>
            {id === "sdk" ? "SDK (3 lines)" : id}
          </button>
        ))}
        <CopyButton text={snippets[tab]} />
      </div>
      <pre className="mono">{snippets[tab]}</pre>
      <div className="probe">
        <select
          value={target?.id}
          onChange={(event) => setTarget(TARGETS.find((item) => item.id === event.target.value))}
          aria-label="Endpoint to probe"
        >
          {TARGETS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <button type="button" onClick={run} disabled={loading}>
          {loading ? "Probing…" : "Probe live 402 quote"}
        </button>
      </div>
      {loading ? (
        <pre className="mono wrap" aria-busy="true">
          <Sk height={13} width="70%" />
          <Sk height={13} width="90%" />
          <Sk height={13} width="55%" />
        </pre>
      ) : null}
      {probe && !loading ? (
        <pre className="mono wrap">
          {probe.error
            ? `HTTP ${probe.status || "error"}: ${probe.error}`
            : [`HTTP ${probe.status}`, ...(probe.accepts ?? []).map(describeAccept), `bazaar: ${probe.bazaar ? "discoverable" : "no"}`].join("\n")}
        </pre>
      ) : null}
    </section>
  );
}
