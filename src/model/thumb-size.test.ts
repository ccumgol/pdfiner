import { describe, expect, it } from "vitest";
import { canStepThumb, clampThumb, columnsIn, stepThumb } from "./thumb-size";

describe("thumbnail size", () => {
  it("steps to the next size and stops at the ends", () => {
    expect(stepThumb(152, 1)).toBe(200);
    expect(stepThumb(152, -1)).toBe(124);
    expect(stepThumb(130, -1)).toBe(124);
    expect(stepThumb(430, 1)).toBe(430);
    expect(stepThumb(48, -1)).toBe(48);
  });

  it("knows when a step changes nothing", () => {
    expect(canStepThumb(48, -1)).toBe(false);
    expect(canStepThumb(430, 1)).toBe(false);
    expect(canStepThumb(152, 1)).toBe(true);
  });

  it("keeps a saved size within the limits", () => {
    expect(clampThumb(3)).toBe(48);
    expect(clampThumb(9999)).toBe(430);
  });

  it("counts the columns that fit, never fewer than one", () => {
    expect(columnsIn(164, 152, 8)).toBe(1);
    expect(columnsIn(260, 64, 8)).toBe(3);
    expect(columnsIn(0, 152, 8)).toBe(1);
  });
});
