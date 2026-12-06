import { HASHSCAN } from "../../lib/api";
import type { Identity, PaymentPreferenceEntry } from "../../lib/identity-types";
import { Disclosure } from "../Disclosure";
import { HashChip } from "../HashChip";

const USDC_EVM = "0x0000000000000000000000000000000000068cda";
const SEPOLIA_ETHERSCAN = "https://sepolia.etherscan.io/address";
const ENDPOINT_KEYS = ["agent-endpoint[a2a]", "agent-endpoint[ucp]", "agent-endpoint[web]"];

function describeEntry(entry: PaymentPreferenceEntry, index: number): string {
  const chain = entry.chainId === "296" ? "Hedera testnet (chain 296)" : `chain ${entry.chainId}`;
  if (entry.address === null) return `${index + 1}. ${chain} · native HBAR`;
  const asset = entry.address.toLowerCase() === USDC_EVM ? "USDC 0.0.429274" : entry.address;
  return `${index + 1}. ${chain} · ${asset}`;
}

function Pill({ ok, children }: { ok: boolean | null; children: string }) {
  return <span className={`chip${ok ? "" : " off"}`}>{children}</span>;
}

export function IdentityCard({ identity }: { identity: Identity }) {
  const { ens, erc8004, hcs14, hedera } = identity;
  return (
    <>
      <section className="card">
        <h2>Identity</h2>
        {ens ? (
          <>
            <p className="hero-number">
              <a href={ens.explorerUrl}>{ens.ensName}</a>
            </p>
            <p>
              <a href={ens.appUrl}>ENS app</a> <Pill ok={ens.resolved}>RESOLVED</Pill> <Pill ok={ens.ensip25Verified}>ENSIP-25 VERIFIED</Pill>{" "}
              <Pill ok={ens.eacDelegatedToAgent}>EAC DELEGATED</Pill>
            </p>
            {ens.resolverAddress ? (
              <p className="muted">
                ROLE_SET_TEXT | ROLE_SET_DATA delegated to the agent on PermissionedResolver{" "}
                <a href={`${SEPOLIA_ETHERSCAN}/${ens.resolverAddress}`} className="mono">
                  {ens.resolverAddress.slice(0, 6)}…{ens.resolverAddress.slice(-4)}
                </a>
              </p>
            ) : null}
            <dl className="proof">
              {ENDPOINT_KEYS.map((key) => (
                <div key={key} className="contents">
                  <dt className="mono">{key}</dt>
                  <dd>{ens.textRecords[key] ? <a href={ens.textRecords[key] ?? ""}>{ens.textRecords[key]}</a> : "not set"}</dd>
                </div>
              ))}
              <dt className="mono">payment-preference</dt>
              <dd>
                {ens.ensip31Raw ? null : "not set"}
                <ol className="plain">
                  {ens.ensip31Decoded.map((entry, index) => (
                    <li key={`${entry.chainId}-${entry.address}`}>{describeEntry(entry, index)}</li>
                  ))}
                </ol>
              </dd>
            </dl>
          </>
        ) : (
          <p className="muted">No ENS name is configured.</p>
        )}
        <dl className="proof">
          <dt>ERC-8004</dt>
          <dd>
            {erc8004.agentId ? `#${erc8004.agentId}` : "not registered"}
            {erc8004.hashScanTxUrl ? (
              <>
                {" "}
                · <a href={erc8004.hashScanTxUrl}>mint tx</a>
              </>
            ) : null}{" "}
            · <a href={erc8004.registrationUrl}>erc8004.json</a> · <span className="mono">{erc8004.agentRegistry}</span>
          </dd>
          <dt>HCS-14 UAID</dt>
          <dd>
            {hcs14.uaid ? <HashChip value={hcs14.uaid} href={hcs14.registryUrl ?? undefined} /> : "not registered"}
          </dd>
          <dt>Hedera testnet account</dt>
          <dd className="mono">
            {hedera.accountId ? <a href={hedera.hashScanAccountUrl ?? `${HASHSCAN}/account/${hedera.accountId}`}>{hedera.accountId}</a> : "unknown"}
            {hedera.evmAddress ? ` · ${hedera.evmAddress}` : ""}
          </dd>
        </dl>
      </section>
      {ens ? (
        <Disclosure title="Raw ENS records">
          <dl className="proof">
            {ens.ensip25Key ? (
              <>
                <dt className="mono">{ens.ensip25Key}</dt>
                <dd className="wrap-text mono">{`"${ens.textRecords[ens.ensip25Key] ?? ""}"`}</dd>
              </>
            ) : null}
            <dt className="mono">agent-context</dt>
            <dd className="wrap-text ctx">{ens.textRecords["agent-context"] ?? "not set"}</dd>
            <dt className="mono">payment-preference (raw)</dt>
            <dd>{ens.ensip31Raw ? <HashChip value={ens.ensip31Raw} /> : "not set"}</dd>
          </dl>
        </Disclosure>
      ) : null}
    </>
  );
}
