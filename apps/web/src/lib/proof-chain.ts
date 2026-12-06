import type { BrowserVerifyResult } from "./verify-receipt";

export type StepState = "idle" | "checking" | "ok" | "fail";

export const STEP_COUNT = 5;
export const REVEAL_STAGGER_MS = 350;

export function cascadeOutcomes(result: BrowserVerifyResult): StepState[] {
  const { payloadHashMatches, signatureValid, hcsMessageMatches } = result.checks;
  const own = [payloadHashMatches, payloadHashMatches, signatureValid, hcsMessageMatches, result.valid];
  let failed = false;
  return own.map((passed, index): StepState => {
    if (failed) return index === STEP_COUNT - 1 ? "fail" : "idle";
    if (!passed) {
      failed = true;
      return "fail";
    }
    return "ok";
  });
}

export function proofStepStates(result: BrowserVerifyResult | null, running: boolean, revealed: number): StepState[] {
  if (!result) return Array.from({ length: STEP_COUNT }, (): StepState => (running ? "checking" : "idle"));
  const outcomes = cascadeOutcomes(result);
  return outcomes.map((outcome, index): StepState => (index < revealed ? outcome : "checking"));
}
