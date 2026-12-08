// Finds the printed content on a scanned page from a small grayscale render.
// Scans often carry dark scanner-lid borders and edge shadows, and dust
// specks in the margins, so: rows/columns that are mostly dark count as
// border (ignored), and small ink islands far from the main content are
// dropped. Pure function so it can be tested without mupdf.

export type PixelRect = { x: number; y: number; width: number; height: number };

export type GrayImage = {
  /** One byte per pixel, 0 = black. */
  pixels: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  /** Bytes per row; defaults to width. */
  stride?: number;
};

const DARK_BELOW = 160;
/** A line near the edge darker than this fraction is scanner border or shadow. */
const BORDER_RATIO = 0.6;
/** Borders and shadows only occur this close to the image edge (fraction of size). */
const EDGE_ZONE_RATIO = 0.08;
/** A line needs at least this fraction of dark pixels to count as content. */
const MIN_INK_RATIO = 0.004;
/** Gaps wider than this fraction of the page split content into islands. */
const ISLAND_GAP_RATIO = 0.08;
/** Islands with less than this share of all ink are dropped (dust, page numbers stay if large enough). */
const MIN_ISLAND_SHARE = 0.01;

type Profile = { rows: number[]; cols: number[] };

function inkProfile({ pixels, width, height, stride = width }: GrayImage): Profile {
  const rows = new Array<number>(height).fill(0);
  const cols = new Array<number>(width).fill(0);
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    for (let x = 0; x < width; x++) {
      if (pixels[row + x] < DARK_BELOW) {
        rows[y]++;
        cols[x]++;
      }
    }
  }
  return { rows, cols };
}

/**
 * Zeroes lines that look like border, and takes the border lines' dark
 * pixels out of the crossing direction so they do not count as content.
 */
function borderLines(profile: readonly number[], crossLength: number): boolean[] {
  const zone = Math.ceil(profile.length * EDGE_ZONE_RATIO);
  return profile.map((n, i) => (i < zone || i >= profile.length - zone) && n > crossLength * BORDER_RATIO);
}

function withoutBorders(profile: Profile, width: number, height: number): Profile {
  const borderRows = borderLines(profile.rows, width);
  const borderCols = borderLines(profile.cols, height);
  const borderRowCount = borderRows.filter(Boolean).length;
  const borderColCount = borderCols.filter(Boolean).length;
  return {
    rows: profile.rows.map((n, y) => (borderRows[y] ? 0 : Math.max(0, n - borderColCount))),
    cols: profile.cols.map((n, x) => (borderCols[x] ? 0 : Math.max(0, n - borderRowCount))),
  };
}

/** [start, end) of the main content along one axis, or null when empty. */
export function mainSpan(profile: readonly number[], crossLength: number): [number, number] | null {
  const minInk = Math.max(1, crossLength * MIN_INK_RATIO);
  const maxGap = Math.max(1, Math.round(profile.length * ISLAND_GAP_RATIO));
  const islands: { start: number; end: number; ink: number }[] = [];
  let gap = Infinity;
  profile.forEach((ink, i) => {
    if (ink < minInk) {
      gap++;
      return;
    }
    const last = islands.at(-1);
    if (last && gap <= maxGap) {
      last.end = i + 1;
      last.ink += ink;
    } else {
      islands.push({ start: i, end: i + 1, ink });
    }
    gap = 0;
  });
  const total = islands.reduce((sum, s) => sum + s.ink, 0);
  const kept = islands.filter((s) => s.ink >= total * MIN_ISLAND_SHARE);
  if (kept.length === 0) return null;
  return [kept[0].start, kept[kept.length - 1].end];
}

/** Bounding box of the content in pixels, or null for a blank page. */
export function findContentBounds(image: GrayImage): PixelRect | null {
  const profile = withoutBorders(inkProfile(image), image.width, image.height);
  const ys = mainSpan(profile.rows, image.width);
  const xs = mainSpan(profile.cols, image.height);
  if (!ys || !xs) return null;
  return { x: xs[0], y: ys[0], width: xs[1] - xs[0], height: ys[1] - ys[0] };
}
