import { describe, expect, it } from "vitest";
import type { PageRef } from "./pages";
import { coverArea, lineAt, newEditTextMark, sameArea, usedFonts, type TextLine } from "./text-edit";

const line: TextLine = { text: "주일 예배", rect: { x: 100, y: 200, width: 120, height: 16 }, baseline: 213, size: 14, serif: true };

describe("text edits", () => {
  it("makes an edit that starts as the old line, in black", () => {
    const m = newEditTextMark("e1", line, { lines: [], scan: false }, [1, 1, 1]);
    expect(m).toMatchObject({ kind: "edittext", text: "주일 예배", original: "주일 예배", size: 14, serif: true, cover: false, color: [0, 0, 0] });
  });

  it("keeps the size within the line height", () => {
    expect(newEditTextMark("e1", { ...line, size: 27 }, { lines: [], scan: true }, [1, 1, 1]).size).toBe(16);
  });

  it("remembers the line's own font with the characters it can draw", () => {
    const found = { lines: [], scan: false, fonts: { "ABCDEF+Gulim": "주일 예배" } };
    const m = newEditTextMark("e1", { ...line, font: "ABCDEF+Gulim" }, found, [1, 1, 1]);
    expect(m.originalFont).toEqual({ name: "ABCDEF+Gulim", chars: "주일 예배" });
  });

  it("offers no original font on a scan or for a font that cannot be reused", () => {
    const fonts = { "ABCDEF+Gulim": "주일" };
    expect(newEditTextMark("e1", { ...line, font: "ABCDEF+Gulim" }, { lines: [], scan: true, fonts }, [1, 1, 1]).originalFont).toBeUndefined();
    expect(newEditTextMark("e1", { ...line, font: "Other" }, { lines: [], scan: false, fonts }, [1, 1, 1]).originalFont).toBeUndefined();
  });

  it("finds the line under a point", () => {
    expect(lineAt([line], 150, 205)?.text).toBe("주일 예배");
    expect(lineAt([line], 150, 230)).toBeUndefined();
  });

  it("tells when two areas are the same line", () => {
    expect(sameArea(line.rect, { ...line.rect, x: 102 })).toBe(true);
    expect(sameArea(line.rect, { ...line.rect, y: 220 })).toBe(false);
  });

  it("lists the fonts the edits need", () => {
    const page: PageRef = {
      key: "a", docId: 1, srcIndex: 0, rotation: 0, width: 600, height: 800,
      marks: [newEditTextMark("e1", line, { lines: [], scan: false }, [1, 1, 1]), newEditTextMark("e2", { ...line, serif: false }, { lines: [], scan: false }, [1, 1, 1])],
    };
    expect([...usedFonts([page])].sort()).toEqual(["sans", "serif"]);
    expect(usedFonts([{ ...page, marks: undefined }]).size).toBe(0);
  });
});

describe("coverArea", () => {
  it("reaches below a box that ends on the baseline, so letters' bottoms are covered", () => {
    const line = { rect: { x: 60, y: 352, width: 443, height: 10 }, baseline: 362, size: 12 };
    expect(coverArea(line)).toEqual({ x: 60, y: 352, width: 443, height: 13 });
  });

  it("keeps a box that already reaches below the letters", () => {
    const line = { rect: { x: 10, y: 100, width: 50, height: 16 }, baseline: 112, size: 12 };
    expect(coverArea(line)).toEqual(line.rect);
  });
});
