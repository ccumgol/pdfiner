// Pure helpers for the scan clean-up wizard: placing a paper-sized frame on
// every page from its detected content, finding pages a person should look
// at, and snapshots of the crops and skews a step changes so the step can be
// undone on its own.
import {
  clampRect,
  mirrorX,
  orientedPaper,
  pageSize,
  rotatedSize,
  rotateRect,
  unrotateRect,
  type CropRect,
  type Size,
} from "./crop";
import type { PageRef } from "./pages";

export const WIZARD_STEPS = ["import", "skew", "place", "review", "save"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/**
 * Where the paper-sized frame goes. In "content" mode each page's frame is
 * placed from its own detected content (flatbed scans sit in slightly
 * different places). In "mirror" mode the first page with content sets the
 * frame; same-parity pages reuse it and the others get it mirrored.
 * Horizontally the frame is centred on the content or keeps a binding
 * margin (left on odd pages, right on even ones); vertically it is centred
 * or keeps a top margin above the content. With `beyondPage`, the frame
 * may reach past the scan's edge (the saved page gets white there), so a
 * sheet scanned off-centre still ends up centred; otherwise it is kept on
 * the page.
 */
export type PlaceOptions = {
  readonly mode: "content" | "mirror";
  readonly horizontal: "center" | "gutter";
  readonly vertical: "center" | "top";
  /** Binding margin, points. */
  readonly gutterPt: number;
  /** Top margin, points. */
  readonly topPt: number;
  readonly beyondPage: boolean;
};

export const DEFAULT_PLACE: PlaceOptions = {
  mode: "content",
  horizontal: "center",
  vertical: "center",
  gutterPt: 0,
  topPt: 0,
  beyondPage: true,
};

/** Content rects (unrotated page space) by page key; null where none was found. */
export type Contents = ReadonlyMap<string, CropRect | null>;

function displayOf(p: PageRef): Size {
  return rotatedSize(pageSize(p), p.rotation);
}

/** Frame (display space) of `paper` for page number `index + 1`, placed by `opts`. */
function frameFor(p: PageRef, index: number, content: CropRect | null | undefined, paper: Size, opts: PlaceOptions): CropRect {
  const display = displayOf(p);
  const size = orientedPaper(paper, display);
  const fit = (r: CropRect) => (opts.beyondPage ? r : clampRect(r, display));
  if (!content) return fit({ x: (display.width - size.width) / 2, y: (display.height - size.height) / 2, ...size });
  const c = rotateRect(content, p.rotation, pageSize(p));
  const bindingLeft = index % 2 === 0; // odd page numbers bind on the left
  const x =
    opts.horizontal === "center"
      ? c.x + (c.width - size.width) / 2
      : bindingLeft
        ? c.x - opts.gutterPt
        : c.x + c.width + opts.gutterPt - size.width;
  const y = opts.vertical === "center" ? c.y + (c.height - size.height) / 2 : c.y - opts.topPt;
  return fit({ x, y, ...size });
}

const toCrop = (p: PageRef, frame: CropRect, opts: PlaceOptions) =>
  unrotateRect(opts.beyondPage ? frame : clampRect(frame, displayOf(p)), p.rotation, pageSize(p));

/** Crops (unrotated page space) for every page, by key. */
export function placeFrames(pages: readonly PageRef[], contents: Contents, paper: Size, opts: PlaceOptions): Map<string, CropRect> {
  if (opts.mode === "content") {
    return new Map(pages.map((p, i) => [p.key, toCrop(p, frameFor(p, i, contents.get(p.key), paper, opts), opts)]));
  }
  const refIndex = Math.max(0, pages.findIndex((p) => contents.get(p.key)));
  const ref = pages[refIndex];
  if (!ref) return new Map();
  const frame = frameFor(ref, refIndex, contents.get(ref.key), paper, opts);
  return new Map(
    pages.map((p, i) => {
      const same = i % 2 === refIndex % 2;
      return [p.key, toCrop(p, same ? frame : mirrorX(frame, displayOf(p).width), opts)];
    }),
  );
}

/** A crop (unrotated page space) moved by (dx, dy) as seen on screen. */
export function shiftCrop(p: PageRef, crop: CropRect, dx: number, dy: number): CropRect {
  const f = rotateRect(crop, p.rotation, pageSize(p));
  return unrotateRect({ ...f, x: f.x + dx, y: f.y + dy }, p.rotation, pageSize(p));
}

export type ReviewReason = "noContent" | "overflow" | "noSkew";

/** Slack for rounding when checking that content fits the frame, points. */
const FIT_TOLERANCE_PT = 0.5;

function inside(inner: CropRect, outer: CropRect): boolean {
  const t = FIT_TOLERANCE_PT;
  return (
    inner.x >= outer.x - t &&
    inner.y >= outer.y - t &&
    inner.x + inner.width <= outer.x + outer.width + t &&
    inner.y + inner.height <= outer.y + outer.height + t
  );
}

/** Why a page should be looked at by hand; empty when it looks fine. */
export function reviewReasons(p: PageRef, content: CropRect | null | undefined, skewMeasured: boolean): ReviewReason[] {
  const reasons: ReviewReason[] = [];
  if (!content) reasons.push("noContent");
  else if (p.crop && !inside(content, p.crop)) reasons.push("overflow");
  if (!skewMeasured) reasons.push("noSkew");
  return reasons;
}

/** Degrees from the typical angle of the same side of the sheet that count as unusual. */
const OUTLIER_DEG = 1.5;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Pages whose measured angle is far from the others on the same side (odd or even pages). */
export function skewOutliers(order: readonly string[], angles: ReadonlyMap<string, number>): Set<string> {
  const out = new Set<string>();
  for (const parity of [0, 1]) {
    const keys = order.filter((k, i) => i % 2 === parity && angles.has(k));
    const typical = keys.length > 0 ? median(keys.map((k) => angles.get(k) ?? 0)) : 0;
    keys.forEach((k) => Math.abs((angles.get(k) ?? 0) - typical) > OUTLIER_DEG && out.add(k));
  }
  return out;
}

/** Sets the crop of the pages in `crops` (undefined removes it); others are kept. */
export function setCrops(pages: readonly PageRef[], crops: ReadonlyMap<string, CropRect | undefined>): PageRef[] {
  return pages.map((p) => (crops.has(p.key) && crops.get(p.key) !== p.crop ? { ...p, crop: crops.get(p.key) } : p));
}

export function cropsOf(pages: readonly PageRef[], keys: ReadonlySet<string>): Map<string, CropRect | undefined> {
  return new Map(pages.filter((p) => keys.has(p.key)).map((p) => [p.key, p.crop]));
}

export function skewsOf(pages: readonly PageRef[], keys: ReadonlySet<string>): Map<string, number> {
  return new Map(pages.filter((p) => keys.has(p.key)).map((p) => [p.key, p.skew ?? 0]));
}
