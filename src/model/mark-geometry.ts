// Where a mark lies on the page and how it moves and stretches. Points are
// in the page's unrotated space (see marks.ts).
import type { CropRect } from "./crop";
import { boundsOf, NOTE_SIZE, type Mark, type Point } from "./marks";
import { bendPoint, bendThrough } from "./shapes";

/** The smallest rect holding both rects. */
const union = (a: CropRect, b: CropRect): CropRect => boundsOf([
  { x: a.x, y: a.y },
  { x: a.x + a.width, y: a.y + a.height },
  { x: b.x, y: b.y },
  { x: b.x + b.width, y: b.y + b.height },
]);

/** The area a mark covers on the page (for selection and hit tests). */
export function markBounds(m: Mark): CropRect {
  switch (m.kind) {
    case "bigarrow":
      return boundsOf([m.from, m.to, bendPoint(m.from, m.to, m.bend)]);
    case "line":
    case "arrow":
    case "elbow":
      return boundsOf([m.from, m.to]);
    case "note":
      return { x: m.at.x, y: m.at.y, width: NOTE_SIZE, height: NOTE_SIZE };
    case "ink":
      return boundsOf(m.strokes.flat());
    case "erase": {
      const b = boundsOf(m.strokes.flat());
      const r = m.width / 2;
      return { x: b.x - r, y: b.y - r, width: b.width + m.width, height: b.height + m.width };
    }
    case "callout":
      return union(m.rect, { ...m.anchor, width: 0, height: 0 });
    default:
      return m.rect;
  }
}

const shiftPoint = (p: Point, dx: number, dy: number): Point => ({ x: p.x + dx, y: p.y + dy });
const shiftRect = (r: CropRect, dx: number, dy: number): CropRect => ({ ...r, x: r.x + dx, y: r.y + dy });

/** The mark moved by (dx, dy) points. */
export function moveMark(m: Mark, dx: number, dy: number): Mark {
  switch (m.kind) {
    case "line":
    case "arrow":
    case "bigarrow":
    case "elbow":
      return { ...m, from: shiftPoint(m.from, dx, dy), to: shiftPoint(m.to, dx, dy) };
    case "note":
      return { ...m, at: shiftPoint(m.at, dx, dy) };
    case "ink":
    case "erase":
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => shiftPoint(p, dx, dy))) };
    case "callout":
      return { ...m, rect: shiftRect(m.rect, dx, dy), anchor: shiftPoint(m.anchor, dx, dy) };
    case "edittext":
      // A rewritten line stays where the old line was.
      return m;
    default:
      return { ...m, rect: shiftRect(m.rect, dx, dy) };
  }
}

/** Maps a point from rect `a` onto rect `b`, keeping its relative place. */
const remap = (p: Point, a: CropRect, b: CropRect): Point => ({
  x: b.x + (a.width > 0 ? ((p.x - a.x) / a.width) * b.width : 0),
  y: b.y + (a.height > 0 ? ((p.y - a.y) / a.height) * b.height : 0),
});

const remapRect = (r: CropRect, a: CropRect, b: CropRect): CropRect => {
  const tl = remap(r, a, b);
  const br = remap({ x: r.x + r.width, y: r.y + r.height }, a, b);
  return { x: tl.x, y: tl.y, width: br.x - tl.x, height: br.y - tl.y };
};

/** The mark stretched so its bounds become `to`. Notes only move. */
export function resizeMark(m: Mark, to: CropRect): Mark {
  const from = markBounds(m);
  switch (m.kind) {
    case "bigarrow": {
      const [a, b] = [remap(m.from, from, to), remap(m.to, from, to)];
      if (!m.bend) return { ...m, from: a, to: b };
      return { ...m, from: a, to: b, bend: bendThrough(a, b, remap(bendPoint(m.from, m.to, m.bend), from, to)) };
    }
    case "line":
    case "arrow":
    case "elbow":
      return { ...m, from: remap(m.from, from, to), to: remap(m.to, from, to) };
    case "note":
      return { ...m, at: { x: to.x, y: to.y } };
    case "edittext":
      return m;
    case "ink":
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => remap(p, from, to))) };
    case "erase": {
      // Stretch the strokes' own box (bounds include half the brush).
      const own = boundsOf(m.strokes.flat());
      const r = m.width / 2;
      const inner = { x: to.x + r, y: to.y + r, width: Math.max(0, to.width - m.width), height: Math.max(0, to.height - m.width) };
      return { ...m, strokes: m.strokes.map((s) => s.map((p) => remap(p, own, inner))) };
    }
    case "callout":
      return { ...m, rect: remapRect(m.rect, from, to), anchor: remap(m.anchor, from, to) };
    default:
      return { ...m, rect: to };
  }
}
