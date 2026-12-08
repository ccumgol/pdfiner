import { describe, expect, it } from "vitest";
import type { CropRect } from "./crop";
import type { PageRef, Rotation } from "./pages";
import {
  cropsOf,
  DEFAULT_PLACE,
  placeFrames,
  reviewReasons,
  setCrops,
  shiftCrop,
  skewOutliers,
  skewsOf,
  type PlaceOptions,
} from "./wizard";

const B5 = { width: 516, height: 729 }; // B5 JIS in points, rounded
const page = (key: string, rotation: Rotation = 0, extra: Partial<PageRef> = {}): PageRef => ({
  key,
  docId: 1,
  srcIndex: 0,
  rotation,
  width: 612,
  height: 792,
  ...extra,
});
const content = (x: number, y: number): CropRect => ({ x, y, width: 400, height: 600 });
const centre = (r: CropRect) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

describe("placeFrames", () => {
  it("centres the paper on each page's own content", () => {
    const pages = [page("a"), page("b")];
    const contents = new Map([
      ["a", content(60, 80)],
      ["b", content(200, 100)],
    ]);
    const kept = { ...DEFAULT_PLACE, beyondPage: false };
    const crops = placeFrames(pages, contents, B5, kept);
    expect(crops.get("a")).toMatchObject({ width: B5.width, height: B5.height });
    expect(centre(crops.get("a")!).x).toBeCloseTo(260, 0);
    // b's content is further right, so its frame is clamped at the right edge.
    expect(crops.get("b")!.x + B5.width).toBeCloseTo(612, 5);
  });

  it("lets the frame reach past the page so off-centre content stays centred", () => {
    const crops = placeFrames([page("b")], new Map([["b", content(200, 100)]]), B5, DEFAULT_PLACE);
    expect(centre(crops.get("b")!).x).toBeCloseTo(400, 5); // 200 + 400 / 2
    expect(crops.get("b")!.x + B5.width).toBeGreaterThan(612);
  });

  it("centres a page without content on the page itself", () => {
    const crops = placeFrames([page("a")], new Map([["a", null]]), B5, DEFAULT_PLACE);
    expect(centre(crops.get("a")!)).toEqual({ x: 306, y: 396 });
  });

  it("mirrors the first odd page's frame onto even pages", () => {
    const pages = [page("p1"), page("p2"), page("p3")];
    const contents = new Map([
      ["p1", content(60, 80)],
      ["p2", content(150, 80)],
      ["p3", null],
    ]);
    const crops = placeFrames(pages, contents, { width: 400, height: 600 }, { ...DEFAULT_PLACE, mode: "mirror" });
    expect(crops.get("p1")).toEqual(content(60, 80));
    expect(crops.get("p3")).toEqual(content(60, 80));
    expect(crops.get("p2")).toEqual(content(612 - 60 - 400, 80));
  });

  it("works in display space for rotated pages and stores unrotated crops", () => {
    // Content rotated 90°: frame is oriented to the landscape display.
    const crops = placeFrames([page("r", 90)], new Map([["r", content(100, 100)]]), B5, DEFAULT_PLACE);
    const crop = crops.get("r")!;
    // A portrait page shown landscape gets a landscape frame, stored unrotated as portrait.
    expect(crop.width).toBeCloseTo(B5.width);
    expect(crop.height).toBeCloseTo(B5.height);
  });
});

describe("placeFrames position options", () => {
  const paper = { width: 500, height: 700 };
  const opts = (o: Partial<PlaceOptions>): PlaceOptions => ({ ...DEFAULT_PLACE, ...o });
  const pages = [page("p1"), page("p2")];
  const contents = new Map([
    ["p1", content(60, 80)],
    ["p2", content(150, 80)],
  ]);

  it("keeps a top margin above the content", () => {
    const crops = placeFrames(pages, contents, paper, opts({ vertical: "top", topPt: 30 }));
    expect(crops.get("p1")!.y).toBe(50);
  });

  it("keeps a binding margin: left of odd pages, right of even pages", () => {
    const crops = placeFrames(pages, contents, paper, opts({ horizontal: "gutter", gutterPt: 40 }));
    expect(crops.get("p1")!.x).toBe(20); // 60 - 40
    const p2 = crops.get("p2")!;
    expect(p2.x + p2.width).toBe(150 + 400 + 40);
  });

  it("applies the options to the reference page when mirroring", () => {
    const crops = placeFrames(pages, contents, paper, opts({ mode: "mirror", vertical: "top", topPt: 10 }));
    expect(crops.get("p1")!.y).toBe(70);
    expect(crops.get("p2")!.y).toBe(70);
  });
});

describe("reviewReasons", () => {
  const cropped = page("a", 0, { crop: { x: 50, y: 50, width: 500, height: 700 } });

  it("is empty when the content sits inside the crop and the skew was measured", () => {
    expect(reviewReasons(cropped, content(60, 80), true)).toEqual([]);
  });

  it("flags content outside the frame, missing content and an unmeasured skew", () => {
    expect(reviewReasons(cropped, content(200, 80), true)).toEqual(["overflow"]);
    expect(reviewReasons(cropped, null, false)).toEqual(["noContent", "noSkew"]);
  });
});

describe("skewOutliers", () => {
  it("flags angles far from the others on the same side of the sheet", () => {
    const angles = new Map([
      ["p1", 0.5], ["p2", -0.4], ["p3", 0.6], ["p4", -0.5], ["p5", 3.2], ["p6", -0.3],
    ]);
    expect(skewOutliers(["p1", "p2", "p3", "p4", "p5", "p6"], angles)).toEqual(new Set(["p5"]));
  });
});

describe("setCrops, cropsOf and skewsOf", () => {
  it("snapshots and restores crops and skews of the given pages", () => {
    const pages = [page("a", 0, { crop: content(1, 2), skew: 1.5 }), page("b")];
    const keys = new Set(["a", "b"]);
    expect(cropsOf(pages, keys)).toEqual(new Map([["a", content(1, 2)], ["b", undefined]]));
    expect(skewsOf(pages, keys)).toEqual(new Map([["a", 1.5], ["b", 0]]));
    const changed = setCrops(pages, new Map([["a", undefined], ["b", content(5, 5)]]));
    expect(changed[0].crop).toBeUndefined();
    expect(changed[1].crop).toEqual(content(5, 5));
    expect(pages[0].crop).toEqual(content(1, 2)); // input untouched
  });

  it("returns the same page objects when nothing changes", () => {
    const pages = [page("a")];
    expect(setCrops(pages, new Map())[0]).toBe(pages[0]);
  });
});

describe("shiftCrop", () => {
  it("moves the frame as seen on screen, also on turned pages", () => {
    const crop = { x: 10, y: 20, width: 100, height: 200 };
    expect(shiftCrop(page("a"), crop, 5, -3)).toEqual({ x: 15, y: 17, width: 100, height: 200 });
    // Turned 90° clockwise: moving right on screen moves the crop up in page space.
    expect(shiftCrop(page("r", 90), crop, 5, 0)).toEqual({ x: 10, y: 15, width: 100, height: 200 });
  });
});
