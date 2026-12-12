import { describe, expect, it } from "vitest";
import { printDpi } from "./print";

describe("printDpi", () => {
  it("draws short documents sharp", () => {
    expect(printDpi(1)).toBe(200);
    expect(printDpi(50)).toBe(200);
  });

  it("lowers the resolution for longer documents", () => {
    expect(printDpi(51)).toBe(150);
    expect(printDpi(200)).toBe(150);
    expect(printDpi(332)).toBe(110);
  });
});
