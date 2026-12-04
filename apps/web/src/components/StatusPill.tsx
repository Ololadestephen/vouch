type Status = "AGREED" | "DISPUTED" | "PENDING";

const CLASS: Record<Status, string> = { AGREED: "agreed", DISPUTED: "disputed", PENDING: "pending" };

export function StatusPill({ status }: { status: Status }) {
  return <span className={`status ${CLASS[status]}`}>{status}</span>;
}
