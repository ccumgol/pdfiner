// Outlines of the drawn shapes that are more than one PDF primitive: the
// thick tapered arrow, the bent arrow, brush strokes, callout lines and pen
// looks. Shared by the screen (SVG) and the saved file (PDF content), so
// both draw the same shape. Points are in page space (top-left origin).
import type { CropRect } from "./crop";
import type { PenKind, Point } from "./marks";

/** Body width at the head, per point of line width. */
const BODY_PER_WIDTH = 4;
/** Head width as a multiple of the widest body. */
const HEAD_RATIO = 2.2;
/** Head length as a share of head width. */
const HEAD_LENGTH_RATIO = 0.9;
/** The head never takes more than this share of the arrow. */
const MAX_HEAD_SHARE = 0.4;
/** Samples along the body; enough for the eased widening to look smooth. */
const BODY_STEPS = 12;

const lerp = (a: Point, b: Point, f: number): Point => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
const offset = (p: Point, n: Point, d: number): Point => ({ x: p.x + n.x * d, y: p.y + n.y * d });

/** Samples used to measure a bent arrow's length along its curve. */
const CURVE_SAMPLES = 48;

/** Unit normal (left of the direction) of the line from `a` to `b`. */
function normalOf(a: Point, b: Point): Point {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
}

/**
 * The curve of a thick arrow: a quadratic Bezier whose middle lies `bend`
 * points off the straight line (its control point is twice as far out).
 */
function arrowCurve(from: Point, to: Point, bend: number) {
  const control = offset(lerp(from, to, 0.5), normalOf(from, to), 2 * bend);
  const at = (t: number): Point => {
    const u = 1 - t;
    return { x: u * u * from.x + 2 * u * t * control.x + t * t * to.x, y: u * u * from.y + 2 * u * t * control.y + t * t * to.y };
  };
  const tangent = (t: number): Point => {
    const d = { x: 2 * (1 - t) * (control.x - from.x) + 2 * t * (to.x - control.x), y: 2 * (1 - t) * (control.y - from.y) + 2 * t * (to.y - control.y) };
    const length = Math.hypot(d.x, d.y) || 1;
    return { x: d.x / length, y: d.y / length };
  };
  return { at, tangent };
}

/** The parameter where the curve is `distance` points short of its end, and its length. */
function curveCut(at: (t: number) => Point, distanceFromEnd: (length: number) => number): number {
  const lengths = [0];
  for (let i = 1; i <= CURVE_SAMPLES; i++) {
    const a = at((i - 1) / CURVE_SAMPLES), b = at(i / CURVE_SAMPLES);
    lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = lengths[CURVE_SAMPLES];
  const target = total - distanceFromEnd(total);
  const i = lengths.findIndex((l) => l >= target);
  if (i <= 0) return 0;
  const f = (target - lengths[i - 1]) / Math.max(lengths[i] - lengths[i - 1], 1e-9);
  return (i - 1 + f) / CURVE_SAMPLES;
}

/** The middle of a thick arrow's curve: where its bend handle sits. */
export const bendPoint = (from: Point, to: Point, bend = 0): Point => offset(lerp(from, to, 0.5), normalOf(from, to), bend);

/** The bend that puts the middle of the arrow at `p` (its distance off the straight line). */
export function bendThrough(from: Point, to: Point, p: Point): number {
  const mid = lerp(from, to, 0.5);
  const n = normalOf(from, to);
  return (p.x - mid.x) * n.x + (p.y - mid.y) * n.y;
}

/**
 * Closed outline of a thick arrow from `from` to `to`: a body that widens
 * from a pointed tail (eased, so it gains weight early), then a triangle
 * head. With `bend` the body follows a curve and the head its last tangent.
 */
export function bigArrowOutline(from: Point, to: Point, width: number, bend = 0): Point[] {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length === 0) return [from];
  const body = width * BODY_PER_WIDTH;
  const head = body * HEAD_RATIO;
  const curve = arrowCurve(from, to, bend);
  const tBase = curveCut(curve.at, (total) => Math.min(head * HEAD_LENGTH_RATIO, total * MAX_HEAD_SHARE));
  const base = curve.at(tBase);
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= BODY_STEPS; i++) {
    const f = i / BODY_STEPS;
    const half = (body * (1 - (1 - f) * (1 - f))) / 2;
    const t = tBase * f;
    const d = curve.tangent(t);
    const normal = { x: -d.y, y: d.x };
    const p = curve.at(t);
    left.push(offset(p, normal, half));
    right.push(offset(p, normal, -half));
  }
  const headNormal = normalOf(base, to);
  return [...left, offset(base, headNormal, head / 2), to, offset(base, headNormal, -head / 2), ...right.reverse()];
}

/** The bent arrow's three points: across from `from`, then up or down to `to`. */
export const elbowPoints = (from: Point, to: Point): [Point, Point, Point] => [from, { x: to.x, y: from.y }, to];

/** Arrow head wings for a line ending at `tip` coming from `back`. */
export function arrowWings(back: Point, tip: Point, width: number): [Point, Point] {
  const angle = Math.atan2(tip.y - back.y, tip.x - back.x);
  const len = 4 * Math.max(2, width * 1.5);
  const wing = (side: 1 | -1) => ({
    x: tip.x - len * Math.cos(angle + (side * Math.PI) / 6),
    y: tip.y - len * Math.sin(angle + (side * Math.PI) / 6),
  });
  return [wing(1), wing(-1)];
}

/** Where a pen kind's stroke differs from the plain pen. */
export type PenLook = { readonly width: number; readonly opacity: number; readonly multiply: boolean };

/** How much wider a highlighter draws than its stored width. */
export const MARKER_WIDEN = 3;

/** Width factor, opacity and blending of each pen kind. */
export function penLook(kind: PenKind | undefined, width: number): PenLook {
  switch (kind) {
    case "brush":
      return { width: width * 1.5, opacity: 1, multiply: false };
    case "pencil":
      return { width: width * 0.6, opacity: 0.75, multiply: false };
    case "marker":
      return { width: width * MARKER_WIDEN, opacity: 0.4, multiply: true };
    default:
      return { width, opacity: 1, multiply: false };
  }
}

/** Share of a brush stroke's length over which each end thins out. */
const BRUSH_TAPER = 0.25;

/**
 * Closed outline of a brush stroke `width` wide whose two ends thin to a
 * point. A stroke of one point gives a small round dab (four points).
 */
export function brushOutline(stroke: readonly Point[], width: number): Point[] {
  const pts = densify(stroke.filter((p, i) => i === 0 || p.x !== stroke[i - 1].x || p.y !== stroke[i - 1].y), Math.max(1, width));
  if (pts.length < 2) {
    const p = pts[0] ?? { x: 0, y: 0 };
    const r = width / 2;
    return [{ x: p.x - r, y: p.y }, { x: p.x, y: p.y - r }, { x: p.x + r, y: p.y }, { x: p.x, y: p.y + r }];
  }
  const dist = [0];
  for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = dist[dist.length - 1];
  const left: Point[] = [];
  const right: Point[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const normal = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
    const f = total > 0 ? dist[i] / total : 0.5;
    const taper = Math.min(1, Math.min(f, 1 - f) / BRUSH_TAPER);
    const half = (width / 2) * Math.max(0.15, Math.sin((taper * Math.PI) / 2));
    left.push(offset(p, normal, half));
    right.push(offset(p, normal, -half));
  });
  return [...left, ...right.reverse()];
}

/** `pts` with extra points so no step is longer than `step`, for smooth tapering. */
function densify(pts: readonly Point[], step: number): Point[] {
  const out: Point[] = pts.slice(0, 1);
  for (let i = 1; i < pts.length; i++) {
    const n = Math.ceil(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / step);
    for (let k = 1; k <= n; k++) out.push(lerp(pts[i - 1], pts[i], k / n));
  }
  return out;
}

/** The point of `rect` closest to `p` (its edge, or `p` itself inside). */
export function nearestOnRect(rect: CropRect, p: Point): Point {
  return {
    x: Math.min(Math.max(p.x, rect.x), rect.x + rect.width),
    y: Math.min(Math.max(p.y, rect.y), rect.y + rect.height),
  };
}

/** The callout's line from its anchor to the box, or null when the anchor is in the box. */
export function calloutLine(rect: CropRect, anchor: Point): [Point, Point] | null {
  const edge = nearestOnRect(rect, anchor);
  return edge.x === anchor.x && edge.y === anchor.y ? null : [anchor, edge];
}
