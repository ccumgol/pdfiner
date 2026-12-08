// Estimates how far the text on a scanned page is tilted, with a projection
// profile: when the dark pixels are projected onto rows along the right
// angle, text lines stack into sharp peaks, so the sum of squared row counts
// is largest. A coarse search is refined around the best angle. Pure so it
// can be tested without mupdf.
import type { GrayImage, PixelRect } from "./content-bounds";

const DARK_BELOW = 140;
/** Largest tilt searched, in degrees. Flatbed scans are rarely worse. */
export const MAX_DETECT_DEG = 10;
const COARSE_STEP_DEG = 0.5;
const FINE_STEP_DEG = 0.05;
/** Too few dark pixels (a blank or nearly blank page) gives no answer. */
const MIN_POINTS = 400;
/**
 * Row bins per pixel. Wide bins keep the coarse pass from stepping over the
 * peak. The fine pass must not go below one pixel: pixel rows are integers,
 * so sub-pixel bins would favour exactly 0 degrees. Resolution therefore
 * comes from the render DPI (about atan(1 / line length in pixels)).
 */
const COARSE_BINS_PER_PIXEL = 0.25;
const FINE_BINS_PER_PIXEL = 1;
/** Sampling cap keeps detection fast on dense pages. */
const MAX_POINTS = 150_000;

type Points = { xs: Float64Array; ys: Float64Array };

function darkPoints({ pixels, width, height, stride = width }: GrayImage, region: PixelRect): Points {
  const x1 = Math.min(width, region.x + region.width);
  const y1 = Math.min(height, region.y + region.height);
  let count = 0;
  for (let y = region.y; y < y1; y++) for (let x = region.x; x < x1; x++) if (pixels[y * stride + x] < DARK_BELOW) count++;
  const every = Math.max(1, Math.ceil(count / MAX_POINTS));
  const n = Math.floor(count / every);
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  let seen = 0;
  let kept = 0;
  for (let y = region.y; y < y1 && kept < n; y++) {
    for (let x = region.x; x < x1 && kept < n; x++) {
      if (pixels[y * stride + x] >= DARK_BELOW) continue;
      if (seen++ % every === 0) {
        xs[kept] = x;
        ys[kept] = y;
        kept++;
      }
    }
  }
  return { xs: xs.subarray(0, kept), ys: ys.subarray(0, kept) };
}

/** Sharpness of the row profile when rows follow lines tilted by `deg`. */
function profileScore({ xs, ys }: Points, deg: number, binsPerPixel: number, rows: Map<number, number>): number {
  const rad = (deg * Math.PI) / 180;
  const sin = Math.sin(rad);
  const cos = Math.cos(rad);
  rows.clear();
  for (let i = 0; i < xs.length; i++) {
    const row = Math.round((ys[i] * cos - xs[i] * sin) * binsPerPixel);
    rows.set(row, (rows.get(row) ?? 0) + 1);
  }
  let score = 0;
  rows.forEach((n) => (score += n * n));
  return score;
}

type Pass = { from: number; to: number; step: number; binsPerPixel: number };

function bestAngle(points: Points, { from, to, step, binsPerPixel }: Pass, rows: Map<number, number>): number {
  let best = from;
  let bestScore = -1;
  const steps = Math.round((to - from) / step);
  for (let i = 0; i <= steps; i++) {
    const deg = from + i * step; // indexed, so steps do not drift
    const score = profileScore(points, deg, binsPerPixel, rows);
    if (score > bestScore) {
      bestScore = score;
      best = deg;
    }
  }
  return best;
}

/**
 * Tilt of the text in degrees, clockwise positive (in screen coordinates,
 * y down), or null when the page has too little ink to tell. Rotate the
 * page by the negative of this to straighten it.
 */
export function detectTilt(image: GrayImage, region?: PixelRect): number | null {
  const area = region ?? { x: 0, y: 0, width: image.width, height: image.height };
  const points = darkPoints(image, area);
  if (points.xs.length < MIN_POINTS) return null;
  const rows = new Map<number, number>();
  const coarse = bestAngle(
    points,
    { from: -MAX_DETECT_DEG, to: MAX_DETECT_DEG, step: COARSE_STEP_DEG, binsPerPixel: COARSE_BINS_PER_PIXEL },
    rows,
  );
  const fine = bestAngle(
    points,
    { from: coarse - COARSE_STEP_DEG, to: coarse + COARSE_STEP_DEG, step: FINE_STEP_DEG, binsPerPixel: FINE_BINS_PER_PIXEL },
    rows,
  );
  return Math.round(fine * 100) / 100;
}
