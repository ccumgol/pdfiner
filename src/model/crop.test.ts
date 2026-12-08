import { describe, expect, it } from "vitest";
import {
  applyFrame,
  centerOn,
  clampRect,
  clearCrop,
  displayCrop,
  MIN_CROP_PT,
  MM_TO_PT,
  mirrorX,
  nudge,
  paperSize,
  rotateRect,
  scopeKeys,
  unrotateRect,
  type CropRect,
} from "./crop";
import { displaySize, type PageRef, type Rotation } from "./pages";

const LETTER = { width: 612, height: 792 };

function page(key: string, rotation: Rotation = 0, crop?: CropRect): PageRef {
  return { key, docId: 1, srcIndex: 0, rotation, width: 612, height: 792, crop };
}

describe("paperSize", () => {
  it("returns B5 JIS in points and null for a free frame", () => {
    const b5 = paperSize("b5-jis", { width: 0, height: 0 });
    expect(b5?.width).toBeCloseTo(182 * MM_TO_PT);
    expect(b5?.height).toBeCloseTo(257 * MM_TO_PT);
    expect(paperSize("free", { width: 0, height: 0 })).toBeNull();
  });

  it("converts a custom size from millimetres", () => {
    expect(paperSize("custom", { width: 25.4, height: 50.8 })).toEqual({ width: 72, height: 144 });
  });
});

describe("clampRect", () => {
  it("moves a rect back inside the page", () => {
    expect(clampRect({ x: 500, y: -10, width: 200, height: 100 }, LETTER)).toEqual({
      x: 412,
      y: 0,
      width: 200,
      height: 100,
    });
  });

  it("limits the size to the page and to a minimum", () => {
    const r = clampRect({ x: 0, y: 0, width: 1000, height: 1 }, LETTER);
    expect(r.width).toBe(612);
    expect(r.height).toBe(MIN_CROP_PT);
  });
});

describe("mirrorX / centerOn / nudge", () => {
  it("mirrors left and right margins", () => {
    expect(mirrorX({ x: 30, y: 5, width: 500, height: 700 }, 612)).toEqual({ x: 82, y: 5, width: 500, height: 700 });
  });

  it("centres a paper frame on the content", () => {
    const content = { x: 100, y: 100, width: 300, height: 400 };
    expect(centerOn(content, { width: 400, height: 600 }, LETTER)).toEqual({ x: 50, y: 0, width: 400, height: 600 });
  });

  it("nudges but stays on the page", () => {
    const r = { x: 0, y: 0, width: 100, height: 100 };
    expect(nudge(r, 10, -10, LETTER)).toEqual({ x: 10, y: 0, width: 100, height: 100 });
  });
});

describe("rotateRect / unrotateRect", () => {
  const r = { x: 10, y: 20, width: 100, height: 200 };

  it.each([0, 90, 180, 270] as Rotation[])("round-trips at %d degrees", (rotation) => {
    expect(unrotateRect(rotateRect(r, rotation, LETTER), rotation, LETTER)).toEqual(r);
  });

  it("maps the top-left corner to the top-right when rotated 90 degrees clockwise", () => {
    expect(rotateRect(r, 90, LETTER)).toEqual({ x: 792 - 220, y: 10, width: 200, height: 100 });
  });
});

describe("displayCrop / displaySize", () => {
  it("uses the whole page without a crop", () => {
    expect(displayCrop(page("a", 90))).toEqual({ x: 0, y: 0, width: 792, height: 612 });
  });

  it("reports the cropped, rotated size", () => {
    expect(displaySize(page("a", 90, { x: 0, y: 0, width: 400, height: 500 }))).toEqual({ width: 500, height: 400 });
  });
});

describe("scopeKeys", () => {
  const pages = ["a", "b", "c", "d", "e"].map((k) => page(k));

  it("picks odd and even pages by position (1-based)", () => {
    expect([...scopeKeys(pages, "odd", "a", new Set())]).toEqual(["a", "c", "e"]);
    expect([...scopeKeys(pages, "even", "a", new Set())]).toEqual(["b", "d"]);
  });

  it("falls back to the current page when nothing is selected", () => {
    expect([...scopeKeys(pages, "selected", "c", new Set())]).toEqual(["c"]);
    expect([...scopeKeys(pages, "selected", "c", new Set(["d", "b"]))]).toEqual(["b", "d"]);
  });
});

describe("applyFrame", () => {
  const frame = { x: 30, y: 40, width: 500, height: 700 };

  it("mirrors the frame on pages of the other parity", () => {
    const pages = [page("a"), page("b"), page("c")];
    const out = applyFrame(pages, new Set(["a", "b", "c"]), "a", frame, true);
    expect(out[0].crop).toEqual(frame);
    expect(out[1].crop).toEqual({ ...frame, x: 82 });
    expect(out[2].crop).toEqual(frame);
  });

  it("keeps the frame as drawn without mirroring and leaves other pages alone", () => {
    const pages = [page("a"), page("b")];
    const out = applyFrame(pages, new Set(["b"]), "a", frame, false);
    expect(out[0]).toBe(pages[0]);
    expect(out[1].crop).toEqual(frame);
  });

  it("stores the crop in unrotated space for rotated pages", () => {
    const pages = [page("a", 90)];
    const drawn = { x: 0, y: 0, width: 300, height: 200 };
    const [out] = applyFrame(pages, new Set(["a"]), "a", drawn, false);
    expect(displayCrop(out)).toEqual(drawn);
  });
});

describe("clearCrop", () => {
  it("removes crops only from the targets", () => {
    const crop = { x: 0, y: 0, width: 100, height: 100 };
    const pages = [page("a", 0, crop), page("b", 0, crop)];
    const out = clearCrop(pages, new Set(["a"]));
    expect(out[0].crop).toBeUndefined();
    expect(out[1]).toBe(pages[1]);
  });
});
