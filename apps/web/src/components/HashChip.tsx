import { shortHash } from "../lib/api";
import { CopyButton } from "./CopyButton";

export function HashChip({ value, href }: { value: string; href?: string }) {
  return (
    <span className="chip mono">
      {href ? <a href={href}>{shortHash(value)}</a> : shortHash(value)}
      <CopyButton text={value} />
    </span>
  );
}
