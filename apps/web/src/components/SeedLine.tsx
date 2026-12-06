import type { Books } from "../lib/api";
import { formatDate } from "../lib/format";

function topUpNote(count: number | null): string {
  if (count === null) return "Seed deposit verified.";
  if (count === 0) return "No top-ups since (verified on Mirror Node).";
  return `${count} top-up${count === 1 ? "" : "s"} since seed.`;
}

export function SeedLine({ seed }: { seed: Books["seed"] }) {
  if (!seed) return null;
  return (
    <p className="muted">
      <a href={seed.hashScanTxUrl}>
        Seeded once{seed.timestamp ? ` on ${formatDate(seed.timestamp)}` : ""} ({seed.amountHbar} HBAR). {topUpNote(seed.topUpsSinceSeed)}
      </a>
    </p>
  );
}
