import { describe, expect, it } from "vitest";
import { parseFontSize } from "./FontSizeField";

describe("typed font sizes", () => {
  it("takes whole and half points, rounding to the nearest half", () => {
    expect(parseFontSize("13")).toBe(13);
    expect(parseFontSize(" 10.5 ")).toBe(10.5);
    expect(parseFontSize("10,5")).toBe(10.5);
    expect(parseFontSize("11.3")).toBe(11.5);
  });

  it("refuses sizes that are empty, not numbers or out of range", () => {
    expect(parseFontSize("")).toBeNull();
    expect(parseFontSize("abc")).toBeNull();
    expect(parseFontSize("0")).toBeNull();
    expect(parseFontSize("500")).toBeNull();
  });
});
