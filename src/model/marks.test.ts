import { describe, expect, it } from "vitest";
import {
  addMark,
  displayToPage,
  editMarks,
  fitCentered,
  withShownHeight,
  rectForDisplayBox as rectForShown,
  hasWhiteout,
  hexToRgb,
  markBounds,
  moveMark,
  rectForDisplayBox as box,
  removeMark,
  replaceMark,
  resizeMark,
  rgbToHex,
  usedAssets,
  type InkMark,
  type LineMark,
  type Mark,
  type TextMark,
} from "./marks";
import type { PageRef } from "./pages";

const page = (key: string, marks?: Mark[]): PageRef => ({ key, docId: 1, srcIndex: 0, rotation: 0, width: 600, height: 800, marks });
const text: TextMark = { id: "t", kind: "text", rect: { x: 10, y: 20, width: 100, height: 30 }, text: "hi", size: 12, color: [0, 0, 0] };
const line: LineMark = { id: "l", kind: "line", from: { x: 0, y: 0 }, to: { x: 10, y: 20 }, color: [1, 0, 0], width: 2 };
const ink: InkMark = { id: "i", kind: "ink", strokes: [[{ x: 0, y: 0 }, { x: 10, y: 10 }]], color: [0, 0, 1], width: 2 };

describe("markBounds", () => {
  it("covers lines, notes and ink strokes", () => {
    expect(markBounds(line)).toEqual({ x: 0, y: 0, width: 10, height: 20 });
    expect(markBounds({ id: "n", kind: "note", at: { x: 5, y: 6 }, text: "" })).toEqual({ x: 5, y: 6, width: 20, height: 20 });
    expect(markBounds(ink)).toEqual({ x: 0, y: 0, width: 10, height: 10 });
  });
});

describe("moveMark and resizeMark", () => {
  it("moves every point of the mark", () => {
    expect(markBounds(moveMark(text, 5, -5))).toEqual({ x: 15, y: 15, width: 100, height: 30 });
    expect(moveMark(line, 1, 1)).toMatchObject({ from: { x: 1, y: 1 }, to: { x: 11, y: 21 } });
  });

  it("stretches strokes into the new bounds", () => {
    const out = resizeMark(ink, { x: 100, y: 100, width: 20, height: 40 }) as InkMark;
    expect(out.strokes[0]).toEqual([{ x: 100, y: 100 }, { x: 120, y: 140 }]);
  });

  it("does not change the original mark", () => {
    moveMark(text, 50, 50);
    expect(text.rect.x).toBe(10);
  });
});

describe("editMarks", () => {
  it("adds, replaces and removes marks on one page only", () => {
    const pages = [page("a"), page("b")];
    const added = editMarks(pages, "a", addMark(text));
    expect(added[0].marks).toEqual([text]);
    expect(added[1]).toBe(pages[1]);
    const changed = editMarks(added, "a", replaceMark({ ...text, text: "bye" }));
    expect((changed[0].marks?.[0] as TextMark).text).toBe("bye");
    expect(editMarks(changed, "a", removeMark("t"))[0].marks).toBeUndefined();
  });
});

describe("hasWhiteout and usedAssets", () => {
  it("finds whiteouts and referenced images", () => {
    const pages = [page("a", [{ id: "w", kind: "whiteout", rect: text.rect }]), page("b", [{ id: "g", kind: "image", rect: text.rect, asset: "img1" }])];
    expect(hasWhiteout(pages)).toBe(true);
    expect(hasWhiteout([page("c")])).toBe(false);
    expect([...usedAssets(pages)]).toEqual(["img1"]);
  });
});

describe("displayToPage", () => {
  const area = { x: 10, y: 20, width: 100, height: 200 };
  it("adds the crop offset without rotation", () => {
    expect(displayToPage({ x: 1, y: 2 }, 0, area)).toEqual({ x: 11, y: 22 });
  });
  it("undoes each quarter turn", () => {
    // Display top-left corner maps to the page corner that was turned there.
    expect(displayToPage({ x: 0, y: 0 }, 90, area)).toEqual({ x: 10, y: 220 });
    expect(displayToPage({ x: 0, y: 0 }, 180, area)).toEqual({ x: 110, y: 220 });
    expect(displayToPage({ x: 0, y: 0 }, 270, area)).toEqual({ x: 110, y: 20 });
  });
});

describe("fitCentered and colours", () => {
  it("scales a large picture down into the area", () => {
    expect(fitCentered({ width: 400, height: 200 }, { x: 0, y: 0, width: 200, height: 200 }, 0.5)).toEqual({ x: 50, y: 75, width: 100, height: 50 });
    expect(fitCentered({ width: 4, height: 1 }, { x: 0, y: 0, width: 200, height: 200 }, 0.5).width).toBe(4);
    expect(fitCentered({ width: 4, height: 1 }, { x: 0, y: 0, width: 200, height: 200 }, 0.5, true)).toEqual({ x: 50, y: 87.5, width: 100, height: 25 });
  });
  it("round-trips hex colours", () => {
    expect(rgbToHex([1, 0, 0.5])).toBe("#ff0080");
    expect(rgbToHex(hexToRgb("#336699"))).toBe("#336699");
    expect(hexToRgb("nope")).toEqual([0, 0, 0]);
  });
});

describe("rectForDisplayBox", () => {
  it("keeps the clicked point at the box's top-left corner on screen", () => {
    const at = { x: 100, y: 100 };
    const size = { width: 50, height: 20 };
    expect(box(at, size, 0)).toEqual({ x: 100, y: 100, width: 50, height: 20 });
    // Turned a quarter clockwise, the screen's top-left is the page's bottom-left.
    expect(box(at, size, 90)).toEqual({ x: 100, y: 50, width: 20, height: 50 });
    const r180 = box(at, size, 180);
    expect(displayToPage({ x: 0, y: 0 }, 180, r180)).toEqual(at);
    const r270 = box(at, size, 270);
    expect(displayToPage({ x: 0, y: 0 }, 270, r270)).toEqual(at);
  });
});

describe("withShownHeight", () => {
  it("grows a box downwards as shown, whatever the page turn", () => {
    const at = { x: 100, y: 100 };
    for (const turn of [0, 90, 180, 270] as const) {
      const box = rectForShown(at, { width: 200, height: 30 }, turn);
      expect(withShownHeight(box, turn, 60), `turn ${turn}`).toEqual(rectForShown(at, { width: 200, height: 60 }, turn));
    }
  });
});

describe("eraser marks", () => {
  const erase = { id: "e", kind: "erase" as const, strokes: [[{ x: 10, y: 10 }, { x: 30, y: 10 }]], width: 10 };

  it("cover the brush around the path", () => {
    expect(markBounds(erase)).toEqual({ x: 5, y: 5, width: 30, height: 10 });
  });

  it("move with their strokes and resize to the new bounds", () => {
    expect(markBounds(moveMark(erase, 5, 5))).toEqual({ x: 10, y: 10, width: 30, height: 10 });
    expect(markBounds(resizeMark(erase, { x: 5, y: 5, width: 50, height: 10 }))).toEqual({ x: 5, y: 5, width: 50, height: 10 });
  });
});
