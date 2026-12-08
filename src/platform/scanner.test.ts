import { describe, expect, it } from "vitest";
import { scanFileName } from "./scanner";

describe("scanFileName", () => {
  it("uses the local date and time, zero-padded", () => {
    expect(scanFileName(new Date(2026, 0, 5, 9, 7))).toBe("scan-2026-01-05-0907.pdf");
    expect(scanFileName(new Date(2026, 11, 7, 22, 15))).toBe("scan-2026-12-07-2215.pdf");
  });
});
