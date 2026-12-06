import type { ReceiptRow } from "./api";

export type DotKind = "ok" | "outlier" | "failed";
export type Dot = { kind: DotKind; title: string };

const DEVIATION_PERCENT = 100;

export type DotSource = Pick<ReceiptRow, "endpoint" | "stance" | "sources" | "failedSources" | "votes" | "failedClassifiers">;

export function sourceDots(row: DotSource): { dots: Dot[]; label: string } {
  const dots: Dot[] = [];
  if (row.endpoint === "/v1/signal") {
    for (const vote of row.votes ?? []) {
      const agrees = vote.stance === row.stance;
      dots.push({ kind: agrees ? "ok" : "outlier", title: `${vote.classifier}: ${vote.stance}${agrees ? "" : " (dissent)"}` });
    }
    for (const failed of row.failedClassifiers ?? []) dots.push({ kind: "failed", title: `${failed.source}: failed` });
  } else {
    for (const source of row.sources ?? []) {
      const deviation = `${(source.deviationPct * DEVIATION_PERCENT).toFixed(3)}%`;
      dots.push({ kind: source.outlier ? "outlier" : "ok", title: `${source.source}: ${source.value}, deviation ${deviation}${source.outlier ? " (outlier)" : ""}` });
    }
    for (const failed of row.failedSources ?? []) dots.push({ kind: "failed", title: `${failed.source}: failed` });
  }
  const count = (kind: DotKind) => dots.filter((dot) => dot.kind === kind).length;
  const first = row.endpoint === "/v1/signal" ? "in agreement" : "in quorum";
  const second = row.endpoint === "/v1/signal" ? "dissenting" : "outliers";
  return { dots, label: `${count("ok")} ${first}, ${count("outlier")} ${second}, ${count("failed")} failed` };
}
