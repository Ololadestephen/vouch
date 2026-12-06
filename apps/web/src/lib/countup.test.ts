import { describe, expect, it } from "vitest";
import { type CountKind, countUpFrame, formatCount } from "./countup";
import { formatUsd } from "./format";

describe("count-up formatting", () => {
  it("final frame equals the existing formatter output", () => {
    expect(countUpFrame("usd", 0.3743, 1)).toBe(formatUsd(0.3743));
    expect(countUpFrame("usd", -0.00123, 1)).toBe(formatUsd(-0.00123));
    expect(countUpFrame("int", 150, 1)).toBe("150");
    expect(countUpFrame("fixed1", 38.34, 1)).toBe("38.3");
    expect(countUpFrame("pct0", 0.846, 1)).toBe("85%");
    expect(countUpFrame("pct1", 0.84564, 1)).toBe("84.6%");
    expect(countUpFrame("pct1", 1, 2)).toBe("100.0%");
  });

  it("formats each kind like the pages did before", () => {
    const cases: [CountKind, number, string][] = [
      ["usd", 0, "$0.00"],
      ["usd", 12.345, "$12.35"],
      ["usd", 0.0605, "$0.0605"],
      ["int", 14, "14"],
      ["fixed1", 1242.8, "1242.8"],
      ["pct0", 1, "100%"],
      ["pct1", 0.151, "15.1%"],
    ];
    for (const [kind, value, text] of cases) expect(formatCount(kind, value)).toBe(text);
  });

  it("intermediate usd frames keep the final precision so width does not jump", () => {
    expect(countUpFrame("usd", 0.0605, 0.1)).toMatch(/^\$0\.\d{4}$/);
    expect(countUpFrame("usd", 0.000415, 0.1)).toMatch(/^\$0\.\d{6}$/);
    expect(countUpFrame("usd", 12.5, 0.1)).toMatch(/^\$\d+\.\d{2}$/);
  });

  it("starts at zero and rises monotonically", () => {
    expect(countUpFrame("int", 100, 0)).toBe("0");
    const frames = [0.2, 0.5, 0.8].map((p) => Number(countUpFrame("int", 100, p)));
    expect(frames[0]).toBeLessThan(frames[1] ?? 0);
    expect(frames[1]).toBeLessThan(frames[2] ?? 0);
  });
});
