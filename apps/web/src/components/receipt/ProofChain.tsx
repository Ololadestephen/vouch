"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { REVEAL_STAGGER_MS, STEP_COUNT, type StepState, proofStepStates } from "../../lib/proof-chain";
import { type BrowserVerifyInput, type BrowserVerifyResult, verifyReceiptInBrowser } from "../../lib/verify-receipt";

export type ChainStep = { label: string; body: ReactNode };

const GLYPH: Record<StepState, string | null> = { idle: null, checking: null, ok: "✓", fail: "✗" };

function Row({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? "check ok" : "check fail"}>
      <span aria-hidden>{ok ? "✓" : "✗"}</span> {children}
    </li>
  );
}

export function ProofChain({ input, steps }: { input: BrowserVerifyInput; steps: ChainStep[] }) {
  const [result, setResult] = useState<BrowserVerifyResult | null>(null);
  const [running, setRunning] = useState(false);
  const [revealed, setRevealed] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function run() {
    timers.current.forEach(clearTimeout);
    setResult(null);
    setRevealed(0);
    setRunning(true);
    const verified = await verifyReceiptInBrowser(input);
    setResult(verified);
    setRunning(false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setRevealed(STEP_COUNT);
      return;
    }
    timers.current = Array.from({ length: STEP_COUNT }, (_, index) =>
      setTimeout(() => setRevealed(index + 1), (index + 1) * REVEAL_STAGGER_MS),
    );
  }

  const states = proofStepStates(result, running, revealed);
  const done = result !== null && revealed >= STEP_COUNT;
  const failure = result?.error ? `: ${result.error}` : "";
  const signer = `${input.signerAddress.slice(0, 6)}…${input.signerAddress.slice(-4)}`;
  const verdict = states[STEP_COUNT - 1];
  const allSteps: ChainStep[] = [
    ...steps,
    { label: "Verified", body: verdict === "ok" ? "All checks passed" : verdict === "fail" ? "A check failed" : "Not checked yet" },
  ];

  return (
    <div className="verify">
      <ol className="chain">
        {allSteps.map((step, index) => {
          const state = states[index] ?? "idle";
          return (
            <li key={step.label} className={`chain-step ${state}`}>
              <span className="ring mono" aria-hidden="true">
                {GLYPH[state] ?? String(index + 1).padStart(2, "0")}
              </span>
              <span className="micro">{step.label}</span>
              <span className="chain-body">{step.body}</span>
            </li>
          );
        })}
      </ol>
      <div className="verify-row">
        <button type="button" className="verify-button" onClick={run} disabled={running}>
          {running ? "Verifying…" : "Verify in browser"}
        </button>
        <span className="muted"> Re-checks the hash, signature and HCS message here, without trusting Vouch&apos;s server.</span>
      </div>
      {done && result ? (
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
