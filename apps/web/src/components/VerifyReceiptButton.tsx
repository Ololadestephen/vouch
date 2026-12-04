"use client";

import { useState } from "react";
import { type BrowserVerifyInput, type BrowserVerifyResult, verifyReceiptInBrowser } from "../lib/verify-receipt";

function Row({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className={ok ? "check ok" : "check fail"}>
      <span aria-hidden>{ok ? "✓" : "✗"}</span> {children}
    </li>
  );
}

export function VerifyReceiptButton({ input }: { input: BrowserVerifyInput }) {
  const [result, setResult] = useState<BrowserVerifyResult | null>(null);
  const [running, setRunning] = useState(false);

  async function run() {
    setRunning(true);
    setResult(await verifyReceiptInBrowser(input));
    setRunning(false);
  }

  const failure = result?.error ? `: ${result.error}` : "";
  const signer = `${input.signerAddress.slice(0, 6)}…${input.signerAddress.slice(-4)}`;
  return (
    <div className="verify">
      <button type="button" className="verify-button" onClick={run} disabled={running}>
        {running ? "Verifying…" : "Verify in browser"}
      </button>
      <span className="muted"> Re-checks the hash, signature and HCS message here, without trusting Vouch&apos;s server.</span>
      {result ? (
        <>
          <ul className="checks">
            <Row ok={result.checks.payloadHashMatches}>
              SHA-256 payload hash matches <code>{result.computedHash.slice(0, 18)}…</code>
            </Row>
            <Row ok={result.checks.signatureValid}>ECDSA signature recovers signer {signer}</Row>
            <Row ok={result.checks.hcsMessageMatches}>
              Hedera Mirror Node HCS message #{input.hcs?.sequenceNumber ?? "n/a"} matches
              {result.hcsConsensusTimestamp ? ` (consensus ${result.hcsConsensusTimestamp})` : ""}
            </Row>
          </ul>
          <div className={result.valid ? "banner ok" : "banner fail"}>
            {result.valid ? "VERIFIED" : `VERIFICATION FAILED${failure}`}
          </div>
        </>
      ) : null}
    </div>
  );
}
