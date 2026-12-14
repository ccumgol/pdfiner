import { describe, expect, it } from "vitest";
import { CHECK_EVERY_MS, checkIsDue, LAST_CHECK_KEY, percentDone, readLastCheck } from "./update-check";

const NOW = 1_800_000_000_000;
const storage = (items: Record<string, string>) => ({ getItem: (k: string) => items[k] ?? null });

describe("checkIsDue", () => {
  it("checks the first time and once a day after", () => {
    expect(checkIsDue(true, null, NOW)).toBe(true);
    expect(checkIsDue(true, NOW - CHECK_EVERY_MS + 1, NOW)).toBe(false);
    expect(checkIsDue(true, NOW - CHECK_EVERY_MS, NOW)).toBe(true);
  });

  it("never checks when turned off", () => {
    expect(checkIsDue(false, null, NOW)).toBe(false);
  });

  it("checks again when the clock went back", () => {
    expect(checkIsDue(true, NOW + 5000, NOW)).toBe(true);
  });
});

describe("readLastCheck", () => {
  it("reads a kept time and ignores anything else", () => {
    expect(readLastCheck(storage({ [LAST_CHECK_KEY]: String(NOW) }))).toBe(NOW);
    expect(readLastCheck(storage({ [LAST_CHECK_KEY]: "soon" }))).toBeNull();
    expect(readLastCheck(storage({}))).toBeNull();
  });
});

describe("percentDone", () => {
  it("rounds down and stays within 100", () => {
    expect(percentDone(50, 200)).toBe(25);
    expect(percentDone(300, 200)).toBe(100);
    expect(percentDone(10, undefined)).toBeNull();
    expect(percentDone(10, 0)).toBeNull();
  });
});
