import { describe, expect, it } from "vitest";
import { parseJson, tryParseJson } from "./json.js";

describe("json helpers", () => {
  it("parses valid JSON", () => {
    expect(parseJson('{"a":1}')).toEqual({ a: 1 });
    expect(tryParseJson("[1,2]")).toEqual([1, 2]);
  });

  it("throws a clean error from parseJson on malformed input", () => {
    expect(() => parseJson("{nope")).toThrow("malformed JSON");
  });

  it("returns null from tryParseJson on malformed input", () => {
    expect(tryParseJson("{nope")).toBeNull();
  });
});
