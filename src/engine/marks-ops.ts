// Writes a page's marks as standard PDF annotations, so other PDF readers
// can show, move or delete them. Rects arrive in the page's unrotated space
// (top-left origin, as getBounds), which is the space mupdf annotations use
// before the page gets its extra rotation or crop.
import * as mupdf from "mupdf";
import type { CropRect } from "../model/crop";
import type { Mark, Point, Rgb } from "../model/marks";
import { bigArrowOutline, calloutLine, elbowPoints } from "../model/shapes";
import { writeBadge, writeMagnifier, writePenStrokes, writeRoundRect, writeSpotlight, type DrawCtx } from "./drawn-annots";
import { SIGN_HERE_FILL, SIGN_HERE_INK, SIGN_HERE_TEXT, signHereShape } from "../model/sign-here";
import { PdfOpsError } from "./errors";
import { tagGroup } from "./hide-annots";
import { innerBox, textBoxLook, vOffset, type TextAlign } from "../model/text-box";

/** Image bytes by asset id. */
export type AssetBytes = Readonly<Record<string, Uint8Array>>;

const FONT = "Helv";
const WHITE: Rgb = [1, 1, 1];
const HIGHLIGHT_OPACITY = 0.4;
const NOTE_ICON = "Note";

const toRect = (r: CropRect): mupdf.Rect => [r.x, r.y, r.x + r.width, r.y + r.height];
const toPoint = (p: Point): mupdf.Point => [p.x, p.y];
const color = (c: Rgb): mupdf.AnnotColor => [c[0], c[1], c[2]];

/** What a writer needs besides the mark. */
type Ctx = {
  assets: AssetBytes;
  /** The page's own /Rotate (from the source file), before our extra turn. */
  baseRotate: number;
  /** Resources with the bold font Sign Here flags use (made on first use). */
  flagResources: () => mupdf.PDFObject;
  /** For annotations that carry their own look. */
  draw: DrawCtx;
};

type Writer<K extends Mark["kind"]> = (page: mupdf.PDFPage, mark: Extract<Mark, { kind: K }>, ctx: Ctx) => mupdf.PDFAnnotation;

/** Turn (degrees clockwise) from the PDF's unrotated space to where the mark reads upright. */
const uprightTurn = (ctx: Ctx, turn = 0) => (((ctx.baseRotate + turn) % 360) + 360) % 360;

/**
 * The image turned counter-clockwise by `deg` (a multiple of 90). Stamps
 * turn with the page, so a picture is stored pre-turned to stand upright.
 */
function turnImage(image: mupdf.Image, deg: number): mupdf.Image {
  const w = image.getWidth();
  const h = image.getHeight();
  const sideways = deg % 180 !== 0;
  const [W, H] = sideways ? [h, w] : [w, h];
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, W, H], true);
  try {
    pixmap.clear(0);
    // Unit square -> image pixels, turned about the centre into the new box.
    let m = mupdf.Matrix.scale(w, h);
    m = mupdf.Matrix.concat(m, mupdf.Matrix.translate(-w / 2, -h / 2));
    m = mupdf.Matrix.concat(m, mupdf.Matrix.rotate(-deg));
    m = mupdf.Matrix.concat(m, mupdf.Matrix.translate(W / 2, H / 2));
    const device = new mupdf.DrawDevice(mupdf.Matrix.identity, pixmap);
    try {
      device.fillImage(image, m, 1);
      device.close();
    } finally {
      device.destroy();
    }
    return new mupdf.Image(pixmap);
  } finally {
    pixmap.destroy();
  }
}

const QUADDING: Readonly<Record<TextAlign, number>> = { left: 0, center: 1, right: 2 };

/** Lowest point (page space, y down) of the text mupdf drew for `a`; null when it drew none. */
function textBottom(a: mupdf.PDFAnnotation): number | null {
  a.update();
  const list = a.toDisplayList();
  try {
    const text = list.toStructuredText("");
    try {
      const blocks = (JSON.parse(text.asJSON()) as { blocks?: { bbox: { y: number; h: number } }[] }).blocks ?? [];
      return blocks.length === 0 ? null : Math.max(...blocks.map((b) => b.bbox.y + b.bbox.h));
    } finally {
      text.destroy();
    }
  } finally {
    list.destroy();
  }
}

/** A borderless filled box under a text box whose text sits inside a margin or lower down. */
function writeTextBackground(page: mupdf.PDFPage, r: CropRect, fill: Rgb): mupdf.PDFAnnotation {
  const bg = page.createAnnotation("Square");
  bg.setRect(toRect(r));
  bg.setColor(color(fill));
  bg.setInteriorColor(color(fill));
  bg.setBorderWidth(0);
  bg.update();
  return bg;
}

/**
 * A FreeText annotation. Its text fills /Rect from the top, so a margin
 * shrinks /Rect and a lower place moves its top down; the background then
 * goes on a box of its own underneath. Text turned on the page keeps the top.
 */
const writeText: Writer<"text"> = (page, m, ctx) => {
  const look = textBoxLook(m);
  const shifted = look.padding > 0 || look.valign !== "top";
  if (look.fill && shifted) tagGroup(ctx.draw.doc, writeTextBackground(page, m.rect, look.fill), m);
  const inner = innerBox(m.rect, look.padding);
  const turn = uprightTurn(ctx, m.turn);
  const a = page.createAnnotation("FreeText");
  a.setRect(toRect(inner));
  // Set even when 0: without /Rotate mupdf guesses from the page instead.
  a.getObject().put("Rotate", turn);
  a.setContents(m.text);
  a.setDefaultAppearance(FONT, m.size, color(m.color));
  a.setBorderWidth(0);
  a.setQuadding(QUADDING[look.align]);
  // On a FreeText /C is the background of /Rect.
  if (look.fill && !shifted) a.setColor(color(look.fill));
  if (look.valign === "top" || turn !== 0) return a;
  const bottom = textBottom(a);
  const dy = bottom === null ? 0 : vOffset(look.valign, inner.height, bottom - inner.y);
  if (dy > 0) a.setRect(toRect({ ...inner, y: inner.y + dy, height: inner.height - dy }));
  return a;
};

const writeImage: Writer<"image"> = (page, m, ctx) => {
  const bytes = ctx.assets[m.asset];
  if (!bytes) throw new PdfOpsError("bad-image", `Missing picture ${m.asset}`);
  let image: mupdf.Image;
  try {
    image = new mupdf.Image(bytes);
  } catch (err) {
    throw new PdfOpsError("bad-image", `Picture is not readable: ${err instanceof Error ? err.message : String(err)}`);
  }
  const deg = uprightTurn(ctx, m.turn);
  let upright = image;
  try {
    if (deg !== 0) upright = turnImage(image, deg);
    const a = page.createAnnotation("Stamp");
    a.setRect(toRect(m.rect));
    a.setStampImage(upright);
    return a;
  } finally {
    if (upright !== image) upright.destroy();
    image.destroy();
  }
};

const writeWhiteout: Writer<"whiteout"> = (page, m) => {
  const a = page.createAnnotation("Square");
  a.setRect(toRect(m.rect));
  a.setColor(color(WHITE));
  a.setInteriorColor(color(WHITE));
  a.setBorderWidth(0);
  return a;
};

const writeBox: Writer<"rect" | "ellipse"> = (page, m, ctx) => {
  if (m.kind === "rect" && m.radius) return writeRoundRect(ctx.draw, { ...m, radius: m.radius });
  const a = page.createAnnotation(m.kind === "rect" ? "Square" : "Circle");
  a.setRect(toRect(m.rect));
  a.setColor(color(m.color));
  if (m.fill) a.setInteriorColor(color(m.fill));
  a.setBorderWidth(m.width);
  return a;
};

const writeLine: Writer<"line" | "arrow"> = (page, m) => {
  const a = page.createAnnotation("Line");
  a.setLine(toPoint(m.from), toPoint(m.to));
  a.setColor(color(m.color));
  a.setBorderWidth(m.width);
  if (m.kind === "arrow") a.setLineEndingStyles("None", "OpenArrow");
  return a;
};

const writeHighlight: Writer<"highlight"> = (page, m) => {
  const a = page.createAnnotation("Highlight");
  const { x, y, width, height } = m.rect;
  // Quad corners: upper-left, upper-right, lower-left, lower-right.
  a.setQuadPoints([[x, y, x + width, y, x, y + height, x + width, y + height]]);
  a.setColor(color(m.color));
  a.setOpacity(HIGHLIGHT_OPACITY);
  return a;
};

const writeNote: Writer<"note"> = (page, m) => {
  const a = page.createAnnotation("Text");
  a.setRect([m.at.x, m.at.y, m.at.x, m.at.y]);
  a.setIcon(NOTE_ICON);
  a.setContents(m.text);
  return a;
};

const writeInk: Writer<"ink"> = (page, m, ctx) => {
  if (m.pen && m.pen !== "pen") return writePenStrokes(ctx.draw, m);
  const a = page.createAnnotation("Ink");
  a.setInkList(m.strokes.map((s) => s.map(toPoint)));
  a.setColor(color(m.color));
  a.setBorderWidth(m.width);
  return a;
};

const writeBigArrow: Writer<"bigarrow"> = (page, m) => {
  const a = page.createAnnotation("Polygon");
  a.setVertices(bigArrowOutline(m.from, m.to, m.width, m.bend).map(toPoint));
  a.setColor(color(m.color));
  a.setInteriorColor(color(m.color));
  a.setBorderWidth(0.5);
  return a;
};

const writeElbow: Writer<"elbow"> = (page, m) => {
  const a = page.createAnnotation("PolyLine");
  a.setVertices(elbowPoints(m.from, m.to).map(toPoint));
  a.setColor(color(m.color));
  a.setBorderWidth(m.width);
  a.setLineEndingStyles("None", "OpenArrow");
  return a;
};

const CALLOUT_BORDER = 1;

const writeCallout: Writer<"callout"> = (page, m) => {
  const a = page.createAnnotation("FreeText");
  a.setRect(toRect(m.rect));
  a.setIntent("FreeTextCallout");
  a.setContents(m.text);
  a.setDefaultAppearance(FONT, m.size, color(m.color));
  // On a FreeText /C is the box's background, so it is left unset (clear).
  a.setBorderWidth(CALLOUT_BORDER);
  const line = calloutLine(m.rect, m.anchor);
  if (line) {
    a.setCalloutLine(line.map(toPoint));
    a.setCalloutStyle("OpenArrow");
  }
  return a;
};

const num = (n: number) => Number(n.toFixed(3)).toString();
const rgbOp = (c: Rgb, op: "rg" | "RG") => `${c.map(num).join(" ")} ${op}`;

/** Content stream of a flag `w` x `h` large, in form space (y up). */
function flagContent(w: number, h: number): string {
  const shape = signHereShape({ width: w, height: h });
  const [first, ...rest] = shape.outline.map((p) => `${num(p.x)} ${num(h - p.y)}`);
  const path = [`${first} m`, ...rest.map((p) => `${p} l`), "h"].join(" ");
  return [
    `${rgbOp(SIGN_HERE_FILL, "rg")} ${rgbOp(SIGN_HERE_INK, "RG")} 0.75 w ${path} B`,
    `${rgbOp(SIGN_HERE_INK, "rg")} BT /F1 ${num(shape.fontSize)} Tf ${num(shape.textX)} ${num(h - shape.baseline)} Td (${SIGN_HERE_TEXT}) Tj ET`,
  ].join("\n");
}

const writeSignHere: Writer<"signhere"> = (page, m, ctx) => {
  const a = page.createAnnotation("Stamp");
  a.setRect(toRect(m.rect));
  a.setIcon("SignHere");
  a.setContents(SIGN_HERE_TEXT);
  const deg = uprightTurn(ctx, m.turn);
  const sideways = deg % 180 !== 0;
  const w = sideways ? m.rect.height : m.rect.width;
  const h = sideways ? m.rect.width : m.rect.height;
  // The form is drawn upright and turned back so it reads upright on the turned page.
  a.setAppearance(null, null, mupdf.Matrix.rotate(deg), [0, 0, w, h], ctx.flagResources(), flagContent(w, h));
  return a;
};

/** Marks that become annotations (erasers, mosaics and rewritten lines are painted into the page, form fields are written by field-ops). */
type AnnotMark = Exclude<Mark, { kind: "erase" | "paper" | "mosaic" | "edittext" | "field" }>;
const PAINTED: ReadonlySet<string> = new Set(["erase", "paper", "mosaic", "edittext", "field"]);

/** Marks whose annotation carries its own look, which update() would redraw plainly. */
const ownLook = (m: AnnotMark) =>
  ["signhere", "badge", "spotlight", "magnifier"].includes(m.kind) ||
  (m.kind === "rect" && !!m.radius) ||
  (m.kind === "ink" && !!m.pen && m.pen !== "pen");

function writeOne(page: mupdf.PDFPage, m: AnnotMark, ctx: Ctx): mupdf.PDFAnnotation {
  switch (m.kind) {
    case "text":
      return writeText(page, m, ctx);
    case "image":
      return writeImage(page, m, ctx);
    case "whiteout":
      return writeWhiteout(page, m, ctx);
    case "rect":
    case "ellipse":
      return writeBox(page, m, ctx);
    case "line":
    case "arrow":
      return writeLine(page, m, ctx);
    case "highlight":
      return writeHighlight(page, m, ctx);
    case "note":
      return writeNote(page, m, ctx);
    case "ink":
      return writeInk(page, m, ctx);
    case "signhere":
      return writeSignHere(page, m, ctx);
    case "bigarrow":
      return writeBigArrow(page, m, ctx);
    case "elbow":
      return writeElbow(page, m, ctx);
    case "callout":
      return writeCallout(page, m, ctx);
    case "badge":
      return writeBadge(ctx.draw, m, ctx.flagResources);
    case "spotlight":
      return writeSpotlight(ctx.draw, m);
    case "magnifier":
      return writeMagnifier(ctx.draw, m);
  }
}

/** Adds `marks` to page `index` of `doc` as annotations with appearances. */
/**
 * Really removes what lies under whiteout areas (text, covered pixels of
 * pictures, covered line art), so it cannot be copied or uncovered later.
 */
function eraseUnderWhiteout(page: mupdf.PDFPage, marks: readonly Mark[]): void {
  const areas = marks.filter((m) => m.kind === "whiteout");
  if (areas.length === 0) return;
  for (const m of areas) page.createAnnotation("Redact").setRect(toRect(m.rect));
  page.applyRedactions(
    false,
    mupdf.PDFPage.REDACT_IMAGE_PIXELS,
    mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED,
    mupdf.PDFPage.REDACT_TEXT_REMOVE,
  );
}

/** Writes marks on page `index` as annotations; `erase` first wipes what whiteout covers. */
export function writeMarks(doc: mupdf.PDFDocument, index: number, marks: readonly Mark[], assets: AssetBytes, erase = false): void {
  if (marks.length === 0) return;
  const page = doc.loadPage(index);
  if (erase) eraseUnderWhiteout(page, marks);
  const rotate = doc.findPage(index).getInheritable("Rotate");
  let resources: mupdf.PDFObject | null = null;
  const flagResources = () => {
    resources ??= doc.newDictionary();
    if (resources.get("Font").isNull()) {
      const fonts = doc.newDictionary();
      fonts.put("F1", doc.addSimpleFont(new mupdf.Font("Helvetica-Bold")));
      resources.put("Font", fonts);
    }
    return resources;
  };
  const baseRotate = rotate.isNumber() ? rotate.asNumber() : 0;
  const ctx: Ctx = { assets, baseRotate, flagResources, draw: { doc, page, baseRotate } };
  for (const m of marks) {
    if (PAINTED.has(m.kind)) continue;
    const annotMark = m as AnnotMark;
    const annot = writeOne(page, annotMark, ctx);
    tagGroup(doc, annot, m);
    if (!ownLook(annotMark)) annot.update();
  }
}
