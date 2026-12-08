import { describe, expect, it } from "vitest";
import { chunkEvery, parseRanges } from "./ranges";

describe("parseRanges", () => {
  it("parses single pages, closed and open ranges", () => {
    const r = parseRanges("1-3, 5, 8-", 10);
    expect(r).toEqual({
      ok: true,
      groups: [
        { label: "1-3", indices: [0, 1, 2] },
        { label: "5", indices: [4] },
        { label: "8-10", indices: [7, 8, 9] },
      ],
    });
  });

  it("accepts a leading open range and full-width commas", () => {
    const r = parseRanges("-2，4", 5);
    expect(r.ok && r.groups.map((g) => g.label)).toEqual(["1-2", "4"]);
  });

  it("reports errors with the bad part", () => {
    expect(parseRanges("", 5)).toMatchObject({ ok: false, error: "empty" });
    expect(parseRanges("1-3, x", 5)).toMatchObject({ ok: false, error: "syntax", part: "x" });
    expect(parseRanges("4-9", 5)).toMatchObject({ ok: false, error: "out-of-range" });
    expect(parseRanges("0", 5)).toMatchObject({ ok: false, error: "out-of-range" });
    expect(parseRanges("4-2", 5)).toMatchObject({ ok: false, error: "reversed" });
    expect(parseRanges("-", 5)).toMatchObject({ ok: false, error: "syntax" });
  });
});

describe("chunkEvery", () => {
  it("splits into equal groups with a short tail", () => {
    expect(chunkEvery(7, 3).map((g) => g.label)).toEqual(["1-3", "4-6", "7"]);
    expect(chunkEvery(4, 2)[1].indices).toEqual([2, 3]);
  });

  it("returns nothing for a bad size", () => {
    expect(chunkEvery(5, 0)).toEqual([]);
    expect(chunkEvery(5, 1.5)).toEqual([]);
  });
});
