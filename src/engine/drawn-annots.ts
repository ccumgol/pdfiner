// Annotations whose look mupdf cannot draw by itself (rounded boxes, number
// badges, brush and highlighter strokes, the spotlight, the magnifier), so
// they carry their own appearance. Each is drawn in the annotation's box in
// page space with y up, then turned by the source page's /Rotate.
import * as mupdf from "mupdf";
import type { CropRect } from "../model/crop";
import type { BadgeMark, InkMark, MagnifierMark, Point, Rgb, SpotlightMark } from "../model/marks";
import { brushOutline, penLook } from "../model/shapes";
import { imageOf, renderArea } from "./page-pixels";

const num = (n: number) => Number(n.toFixed(3)).toString();
const rgb = (c: Rgb, op: "rg" | "RG") => `${c.map(num).join(" ")} ${op}`;
/** Bezier handle length for a quarter circle. */
const KAPPA = 0.5523;
/** Badge digits per diameter. */
const BADGE_FONT_SHARE = 0.55;
/** How dark the spotlight makes the rest of the page. */
export const SPOTLIGHT_DIM = 0.45;
/** Pixels per point of the magnifier's picture. */
const MAGNIFIER_PX_PER_PT = 3;

/** What the writers need besides the mark. */
export type DrawCtx = {
  doc: mupdf.PDFDocument;
  page: mupdf.PDFPage;
  /** The page's own /Rotate (from the source file). */
  baseRotate: number;
};

type Local = (p: Point) => string;
/** Page point -> "x y" in the box's own space (origin bottom-left, y up). */
const localTo = (r: CropRect): Local => (p) => `${num(p.x - r.x)} ${num(r.height - (p.y - r.y))}`;

/** A closed path through `pts`. */
const polygon = (pts: readonly Point[], at: Local) => pts.map((p, i) => `${at(p)} ${i === 0 ? "m" : "l"}`).join(" ") + " h";

/** An ellipse filling `r` as four Bezier curves. */
export function ellipsePath(r: CropRect, at: Local): string {
  const [cx, cy, rx, ry] = [r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2];
  const p = (x: number, y: number) => at({ x, y });
  const [kx, ky] = [rx * KAPPA, ry * KAPPA];
  return [
    `${p(cx + rx, cy)} m`,
    `${p(cx + rx, cy + ky)} ${p(cx + kx, cy + ry)} ${p(cx, cy + ry)} c`,
    `${p(cx - kx, cy + ry)} ${p(cx - rx, cy + ky)} ${p(cx - rx, cy)} c`,
    `${p(cx - rx, cy - ky)} ${p(cx - kx, cy - ry)} ${p(cx, cy - ry)} c`,
    `${p(cx + kx, cy - ry)} ${p(cx + rx, cy - ky)} ${p(cx + rx, cy)} c h`,
  ].join(" ");
}

/** A rectangle with corners rounded by `radius` (kept within half a side). */
export function roundRectPath(r: CropRect, radius: number, at: Local): string {
  const k = Math.max(0, Math.min(radius, r.width / 2, r.height / 2));
  const [x0, y0, x1, y1] = [r.x, r.y, r.x + r.width, r.y + r.height];
  const p = (x: number, y: number) => at({ x, y });
  const c = k * (1 - KAPPA);
  return [
    `${p(x0 + k, y0)} m ${p(x1 - k, y0)} l`,
    `${p(x1 - c, y0)} ${p(x1, y0 + c)} ${p(x1, y0 + k)} c ${p(x1, y1 - k)} l`,
    `${p(x1, y1 - c)} ${p(x1 - c, y1)} ${p(x1 - k, y1)} c ${p(x0 + k, y1)} l`,
    `${p(x0 + c, y1)} ${p(x0, y1 - c)} ${p(x0, y1 - k)} c ${p(x0, y0 + k)} l`,
    `${p(x0, y0 + c)} ${p(x0 + c, y0)} ${p(x0 + k, y0)} c h`,
  ].join(" ");
}

/** Sets the annotation's box and gives it `content` (drawn in that box) as its look. */
function giveLook(ctx: DrawCtx, a: mupdf.PDFAnnotation, box: CropRect, content: string, resources?: mupdf.PDFObject): mupdf.PDFAnnotation {
  const corners: mupdf.Rect = [box.x, box.y, box.x + box.width, box.y + box.height];
  if (a.hasRect()) {
    if (a.hasBorder()) a.setBorderWidth(0);
    a.setRect(corners);
  } else {
    // Ink has no settable box in mupdf; write the PDF /Rect directly.
    const pdfRect = mupdf.Rect.transform(corners, mupdf.Matrix.invert(ctx.page.getTransform()));
    a.getObject().put("Rect", pdfRect);
  }
  a.setAppearance(null, null, mupdf.Matrix.rotate(ctx.baseRotate), [0, 0, box.width, box.height], resources ?? ctx.doc.newDictionary(), content);
  return a;
}

/** Resources with one graphics state /G0 of the given opacity and blending. */
function stateResources(doc: mupdf.PDFDocument, opacity: number, multiply: boolean): mupdf.PDFObject {
  const gs = doc.newDictionary();
  gs.put("ca", opacity);
  gs.put("CA", opacity);
  if (multiply) gs.put("BM", doc.newName("Multiply"));
  const states = doc.newDictionary();
  states.put("G0", gs);
  const res = doc.newDictionary();
  res.put("ExtGState", states);
  return res;
}

const grow = (r: CropRect, by: number): CropRect => ({ x: r.x - by, y: r.y - by, width: r.width + by * 2, height: r.height + by * 2 });

export function writeRoundRect(ctx: DrawCtx, m: { rect: CropRect; color: Rgb; width: number; fill: Rgb | null; radius: number }): mupdf.PDFAnnotation {
  const a = ctx.page.createAnnotation("Square");
  a.setColor([...m.color]);
  if (m.fill) a.setInteriorColor([...m.fill]);
  const box = grow(m.rect, m.width / 2);
  const path = roundRectPath(m.rect, m.radius, localTo(box));
  const paint = m.fill ? `${rgb(m.fill, "rg")} ${path} B` : `${path} S`;
  return giveLook(ctx, a, box, `${rgb(m.color, "RG")} ${num(m.width)} w ${paint}`);
}

export function writeBadge(ctx: DrawCtx, m: BadgeMark, font: () => mupdf.PDFObject): mupdf.PDFAnnotation {
  const a = ctx.page.createAnnotation("Circle");
  a.setColor([...m.color]);
  a.setInteriorColor([...m.color]);
  a.setContents(String(m.number));
  const at = localTo(m.rect);
  const size = m.rect.width * BADGE_FONT_SHARE;
  const text = String(m.number);
  // Helvetica-Bold digits are 0.556 em wide; caps are about 0.72 em tall.
  const tx = (m.rect.width - text.length * 0.556 * size) / 2;
  const ty = (m.rect.height - 0.72 * size) / 2;
  const content = [
    `${rgb(m.color, "rg")} ${ellipsePath(m.rect, at)} f`,
    `1 1 1 rg BT /F1 ${num(size)} Tf ${num(tx)} ${num(ty)} Td (${text}) Tj ET`,
  ].join("\n");
  return giveLook(ctx, a, m.rect, content, font());
}

/** Brush, pencil and highlighter strokes; the plain pen is left to mupdf. */
export function writePenStrokes(ctx: DrawCtx, m: InkMark): mupdf.PDFAnnotation {
  const a = ctx.page.createAnnotation("Ink");
  a.setInkList(m.strokes.map((s) => s.map((p): mupdf.Point => [p.x, p.y])));
  a.setColor([...m.color]);
  const look = penLook(m.pen, m.width);
  a.setBorderWidth(look.width);
  const pts = m.strokes.flat();
  const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)];
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const box = grow({ x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY }, look.width);
  const at = localTo(box);
  const body =
    m.pen === "brush"
      ? m.strokes.map((s) => `${polygon(brushOutline(s, look.width), at)} f`).join("\n")
      : m.strokes.map((s) => (s.length === 1 ? [s[0], s[0]] : s).map((p, i) => `${at(p)} ${i === 0 ? "m" : "l"}`).join(" ") + " S").join("\n");
  const content = `/G0 gs ${rgb(m.color, "rg")} ${rgb(m.color, "RG")} ${num(look.width)} w 1 J 1 j\n${body}`;
  return giveLook(ctx, a, box, content, stateResources(ctx.doc, look.opacity, look.multiply));
}

/** A grey veil over the whole page with a hole where the spotlight is. */
export function writeSpotlight(ctx: DrawCtx, m: SpotlightMark): mupdf.PDFAnnotation {
  const a = ctx.page.createAnnotation("Square");
  const [x0, y0, x1, y1] = ctx.page.getBounds();
  const page = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  const at = localTo(page);
  const hole = m.round ? ellipsePath(m.rect, at) : roundRectPath(m.rect, 0, at);
  a.setContents("Spotlight");
  return giveLook(ctx, a, page, `/G0 gs 0 g ${roundRectPath(page, 0, at)} ${hole} f*`, stateResources(ctx.doc, SPOTLIGHT_DIM, false));
}

/** A round lens with the page content under it enlarged, and a ring. */
export function writeMagnifier(ctx: DrawCtx, m: MagnifierMark): mupdf.PDFAnnotation {
  const zoom = Math.max(1, m.zoom);
  const { x, y, width, height } = m.rect;
  const source = { x: x + (width - width / zoom) / 2, y: y + (height - height / zoom) / 2, width: width / zoom, height: height / zoom };
  const image = imageOf(renderArea(ctx.page, source, MAGNIFIER_PX_PER_PT * zoom));
  try {
    const xobjects = ctx.doc.newDictionary();
    xobjects.put("Im0", ctx.doc.addImage(image));
    const res = ctx.doc.newDictionary();
    res.put("XObject", xobjects);
    const box = grow(m.rect, m.width / 2);
    const at = localTo(box);
    const [lx, ly] = [m.width / 2, m.width / 2];
    const content = [
      `q ${ellipsePath(m.rect, at)} W n 1 g ${ellipsePath(m.rect, at)} f`,
      `${num(width)} 0 0 ${num(height)} ${num(lx)} ${num(ly)} cm /Im0 Do Q`,
      `${rgb(m.color, "RG")} ${num(m.width)} w ${ellipsePath(m.rect, at)} S`,
    ].join("\n");
    const a = ctx.page.createAnnotation("Stamp");
    a.setContents("Magnifier");
    return giveLook(ctx, a, box, content, res);
  } finally {
    image.destroy();
  }
}
