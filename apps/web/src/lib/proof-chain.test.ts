import { describe, expect, it } from "vitest";
import { cascadeOutcomes, proofStepStates } from "./proof-chain";
import type { BrowserVerifyResult } from "./verify-receipt";

const result = (hash: boolean, signature: boolean, hcs: boolean): BrowserVerifyResult => ({
  valid: hash && signature && hcs,
  checks: { payloadHashMatches: hash, signatureValid: signature, hcsMessageMatches: hcs },
  computedHash: "0x00",
  hcsConsensusTimestamp: null,
});

describe("proof chain mapping", () => {
  it("turns every step green when all checks pass", () => {
    expect(cascadeOutcomes(result(true, true, true))).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });

  it("covers sources and median with the payload hash check", () => {
    expect(cascadeOutcomes(result(false, true, true))).toEqual(["fail", "idle", "idle", "idle", "fail"]);
  });

  it("stops the green cascade at a signature failure", () => {
    expect(cascadeOutcomes(result(true, false, true))).toEqual(["ok", "ok", "fail", "idle", "fail"]);
  });

  it("stops at an HCS mismatch", () => {
    expect(cascadeOutcomes(result(true, true, false))).toEqual(["ok", "ok", "ok", "fail", "fail"]);
  });

  it("is idle before verification and checking while it runs", () => {
    expect(proofStepStates(null, false, 0)).toEqual(["idle", "idle", "idle", "idle", "idle"]);
    expect(proofStepStates(null, true, 0)).toEqual(["checking", "checking", "checking", "checking", "checking"]);
  });

  it("reveals results one by one while the rest keep checking", () => {
    const states = proofStepStates(result(true, true, true), false, 2);
    expect(states).toEqual(["ok", "ok", "checking", "checking", "checking"]);
    expect(proofStepStates(result(true, true, true), false, 5)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  });
});
