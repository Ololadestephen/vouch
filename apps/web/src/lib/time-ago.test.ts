import { describe, expect, it } from "vitest";
import { timeAgo } from "./time-ago";

const NOW = Date.parse("2026-12-06T12:00:00.000Z");

describe("timeAgo", () => {
  it("reports minutes, hours and days", () => {
    expect(timeAgo("2026-12-06T11:59:30.000Z", NOW)).toBe("0m ago");
    expect(timeAgo("2026-12-06T11:57:00.000Z", NOW)).toBe("3m ago");
    expect(timeAgo("2026-12-06T09:00:00.000Z", NOW)).toBe("3h ago");
    expect(timeAgo("2026-12-04T11:00:00.000Z", NOW)).toBe("2d ago");
  });

  it("never goes negative for timestamps slightly in the future", () => {
    expect(timeAgo("2026-12-06T12:00:05.000Z", NOW)).toBe("0m ago");
  });
});
