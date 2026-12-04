import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const KEY_PATTERN = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/;

export function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const values: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const match = KEY_PATTERN.exec(line);
    if (match?.[1] !== undefined) values[match[1]] = match[2] ?? "";
  }
  return values;
}

export function updateEnvFile(path: string, updates: Record<string, string>): void {
  const lines = existsSync(path) ? readFileSync(path, "utf8").split("\n") : [];
  const remaining = new Map(Object.entries(updates));
  const next = lines.map((line) => {
    const key = KEY_PATTERN.exec(line)?.[1];
    if (key === undefined || !remaining.has(key)) return line;
    const value = remaining.get(key);
    remaining.delete(key);
    return `${key}=${value}`;
  });
  while (next.length > 0 && next[next.length - 1] === "") next.pop();
  for (const [key, value] of remaining) next.push(`${key}=${value}`);
  writeFileSync(path, `${next.join("\n")}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}
