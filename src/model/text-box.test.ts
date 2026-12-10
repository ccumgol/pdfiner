import { describe, expect, it } from "vitest";
import type { TextMark } from "./marks";
import { clampPadding, innerBox, textBoxLook, vOffset, withTextBoxLook } from "./text-box";

const mark: TextMark = { id: "t", kind: "text", rect: { x: 0, y: 0, width: 100, height: 40 }, text: "a", size: 12, color: [0, 0, 0] };

describe("text box look", () => {
  it("reads old boxes as clear, no margin, top left", () => {
    expect(textBoxLook(mark)).toEqual({ fill: null, padding: 0, align: "left", valign: "top" });
  });

  it("stores only what differs from the default, and can go back", () => {
    const styled = withTextBoxLook(mark, { fill: [1, 0, 0], padding: 4, align: "center", valign: "bottom" });
    expect(styled).toMatchObject({ fill: [1, 0, 0], padding: 4, align: "center", valign: "bottom" });
    expect(withTextBoxLook(styled, textBoxLook(mark))).toEqual(mark);
  });

  it("keeps margins between 0 and 72 pt in half points", () => {
    expect(clampPadding(3.3)).toBe(3.5);
    expect(clampPadding(-2)).toBe(0);
    expect(clampPadding(500)).toBe(72);
    expect(clampPadding(Number.NaN)).toBe(0);
  });

  it("shrinks the box by the margin, never past its middle", () => {
    expect(innerBox(mark.rect, 5)).toEqual({ x: 5, y: 5, width: 90, height: 30 });
    expect(innerBox(mark.rect, 30).height).toBe(0);
  });

  it("places text at the top, middle or bottom of the room left", () => {
    expect(vOffset("top", 100, 20)).toBe(0);
    expect(vOffset("middle", 100, 20)).toBe(40);
    expect(vOffset("bottom", 100, 20)).toBe(80);
    expect(vOffset("bottom", 10, 20)).toBe(0);
  });
});
