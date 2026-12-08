// Crop geometry. A crop is stored per page in the page's own unrotated space
// (points, top-left origin, the space thumbnails render in). The crop screen
// works in display space (after the page's extra rotation); these helpers
// convert between the two and implement paper frames, odd/even mirroring,
// scope and nudging. All functions are pure.
import type { PageRef, Rotation } from "./pages";

export type CropRect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
export type Size = { readonly width: number; readonly height: number };

export const MM_TO_PT = 72 / 25.4;
/** Smallest crop side, so a frame can never collapse to nothing. */
export const MIN_CROP_PT = 36;

export type PaperId = "free" | "letter" | "a4" | "a5" | "b5-iso" | "b5-jis" | "custom";

/** Portrait paper sizes in points. */
export const PAPER_SIZES: Record<Exclude<PaperId, "free" | "custom">, Size> = {
  letter: { width: 612, height: 792 },
  a4: { width: 210 * MM_TO_PT, height: 297 * MM_TO_PT },
  a5: { width: 148 * MM_TO_PT, height: 210 * MM_TO_PT },
  "b5-iso": { width: 176 * MM_TO_PT, height: 250 * MM_TO_PT },
  "b5-jis": { width: 182 * MM_TO_PT, height: 257 * MM_TO_PT },
};

/** Frame size for a paper choice, or null for a free-form frame. */
export function paperSize(id: PaperId, customMm: Size): Size | null {
  if (id === "free") return null;
  if (id === "custom") return { width: customMm.width * MM_TO_PT, height: customMm.height * MM_TO_PT };
  return PAPER_SIZES[id];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/** Keeps the rect inside the page and at least MIN_CROP_PT (or the page) in size. */
export function clampRect(r: CropRect, page: Size): CropRect {
  const width = clamp(r.width, Math.min(MIN_CROP_PT, page.width), page.width);
  const height = clamp(r.height, Math.min(MIN_CROP_PT, page.height), page.height);
  return { x: clamp(r.x, 0, page.width - width), y: clamp(r.y, 0, page.height - height), width, height };
}

/** Left/right mirror image of the rect on a page of the given width. */
export function mirrorX(r: CropRect, pageWidth: number): CropRect {
  return { ...r, x: pageWidth - r.x - r.width };
}

/** A frame of `size` centred on `content`, kept inside the page. */
export function centerOn(content: CropRect, size: Size, page: Size): CropRect {
  const x = content.x + (content.width - size.width) / 2;
  const y = content.y + (content.height - size.height) / 2;
  return clampRect({ x, y, ...size }, page);
}

/** Moves the rect by (dx, dy), staying inside the page. */
/** Paper turned to match the page: landscape pages get a landscape frame. */
export function orientedPaper(size: Size, display: Size): Size {
  const landscape = display.width > display.height;
  return landscape === size.width > size.height ? size : { width: size.height, height: size.width };
}

export function nudge(r: CropRect, dx: number, dy: number, page: Size): CropRect {
  return clampRect({ ...r, x: r.x + dx, y: r.y + dy }, page);
}

/** The page's size before its extra rotation (the space crops are stored in). */
export const pageSize = (p: PageRef): Size => ({ width: p.width, height: p.height });

const sideways = (rotation: Rotation) => rotation % 180 !== 0;

/** Size of an unrotated `size` after rotating clockwise by `rotation`. */
export function rotatedSize(size: Size, rotation: Rotation): Size {
  return sideways(rotation) ? { width: size.height, height: size.width } : size;
}

/** Maps a rect on an unrotated page of `size` into the page rotated clockwise. */
export function rotateRect(r: CropRect, rotation: Rotation, size: Size): CropRect {
  switch (rotation) {
    case 90:
      return { x: size.height - r.y - r.height, y: r.x, width: r.height, height: r.width };
    case 180:
      return { x: size.width - r.x - r.width, y: size.height - r.y - r.height, width: r.width, height: r.height };
    case 270:
      return { x: r.y, y: size.width - r.x - r.width, width: r.height, height: r.width };
    default:
      return r;
  }
}

/** Inverse of rotateRect: a display-space rect back to unrotated page space. */
export function unrotateRect(r: CropRect, rotation: Rotation, size: Size): CropRect {
  const back = ((360 - rotation) % 360) as Rotation;
  return rotateRect(r, back, rotatedSize(size, rotation));
}

/** The page's crop in display space, or the whole page when it has none. */
export function displayCrop(p: PageRef): CropRect {
  const size = pageSize(p);
  return rotateRect(p.crop ?? { x: 0, y: 0, ...size }, p.rotation, size);
}

export type CropScope = "current" | "selected" | "all" | "odd" | "even";

/** Keys of the pages a crop applies to. Odd/even count from 1 in list order. */
export function scopeKeys(
  pages: readonly PageRef[],
  scope: CropScope,
  currentKey: string,
  selected: ReadonlySet<string>,
): Set<string> {
  const pick = (keep: (p: PageRef, i: number) => boolean) =>
    new Set(pages.filter(keep).map((p) => p.key));
  switch (scope) {
    case "current":
      return new Set([currentKey]);
    case "selected":
      return selected.size > 0 ? pick((p) => selected.has(p.key)) : new Set([currentKey]);
    case "all":
      return pick(() => true);
    case "odd":
      return pick((_, i) => i % 2 === 0);
    case "even":
      return pick((_, i) => i % 2 === 1);
  }
}

/**
 * Applies a frame drawn in display space on the current page to every target
 * page. With `mirrorOpposite`, pages of the other parity (odd vs even) get the
 * left/right mirror image, which matches duplex flatbed scans.
 */
export function applyFrame(
  pages: readonly PageRef[],
  targets: ReadonlySet<string>,
  currentKey: string,
  frame: CropRect,
  mirrorOpposite: boolean,
): PageRef[] {
  const parity = (key: string) => pages.findIndex((p) => p.key === key) % 2;
  const currentParity = parity(currentKey);
  return pages.map((p, i) => {
    if (!targets.has(p.key)) return p;
    const display = rotatedSize(pageSize(p), p.rotation);
    const placed = mirrorOpposite && i % 2 !== currentParity ? mirrorX(frame, display.width) : frame;
    const crop = unrotateRect(clampRect(placed, display), p.rotation, pageSize(p));
    return { ...p, crop };
  });
}

/** Removes the crop from the target pages. */
export function clearCrop(pages: readonly PageRef[], targets: ReadonlySet<string>): PageRef[] {
  return pages.map((p) => (targets.has(p.key) && p.crop ? { ...p, crop: undefined } : p));
}
