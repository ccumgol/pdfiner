// MCP tools that add, list and remove marks: text boxes, callouts,
// highlights, notes, shapes, arrows, number badges, whiteout, the content
// eraser, mosaics, spotlights, magnifiers, "Sign Here" flags and saved stamps. Each call is
// one undoable step in the app.
import type { CropRect } from "../model/crop";
import { markBounds, newMarkId, type Mark, type Rgb } from "../model/marks";
import type { PageRef } from "../model/pages";
import { SIGN_HERE_SIZE } from "../model/sign-here";
import { checkPoint, checkRect, checkText, numberOf, pickPage, pickPages, round, ToolError, type Args, type McpContext, type Tool } from "./tool-kit";

const MAX_MARKS_PER_CALL = 100;
const MAX_MARK_TEXT = 5000;
const DEFAULT_TEXT_SIZE = 12;
const MIN_TEXT_SIZE = 4;
const MAX_TEXT_SIZE = 96;
const DEFAULT_STROKE = 2;
const MAX_STROKE = 20;
const DEFAULT_STAMP_WIDTH = 150;
const MAX_RADIUS = 200;
const DEFAULT_MOSAIC_STRENGTH = 8;
const MAX_MOSAIC_STRENGTH = 50;
const DEFAULT_ZOOM = 2;
const MAX_ZOOM = 8;
const WHITE: Rgb = [1, 1, 1];
const BLACK: Rgb = [0, 0, 0];
const RED: Rgb = [0.85, 0.1, 0.1];
const YELLOW: Rgb = [1, 0.9, 0];

/** "#rrggbb" or [r, g, b] with parts 0..1. */
export function parseColor(value: unknown, fallback: Rgb): Rgb {
  if (value === undefined) return fallback;
  if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
    const n = parseInt(value.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  if (Array.isArray(value) && value.length === 3 && value.every((v) => typeof v === "number" && v >= 0 && v <= 1)) {
    return [value[0], value[1], value[2]];
  }
  throw new ToolError('color must be "#rrggbb" or [r, g, b] with parts 0 to 1');
}

function numberIn(value: unknown, fallback: number, min: number, max: number, name: string): number {
  if (value === undefined) return fallback;
  if (typeof value !== "number" || !(value >= min && value <= max)) throw new ToolError(`${name} must be ${min} to ${max}`);
  return value;
}

/** Marks that read upright remember the page turn they were placed for. */
const turnOf = (page: PageRef) => (page.rotation === 0 ? {} : { turn: page.rotation });

const fixedSizeRect = (spec: Args, page: PageRef, size: { width: number; height: number }): CropRect =>
  spec.rect !== undefined ? checkRect(spec.rect, page) : checkRect({ ...checkPoint(spec.at, page, "at"), ...size }, page);

/** The kinds brought over from ReMarkup, or null for another type. */
/** How far a bold arrow may bow, in points either side. */
const MAX_BEND = 400;

function extraMarkFrom(spec: Args, page: PageRef, id: string): Mark | null {
  const color = (fallback: Rgb) => parseColor(spec.color, fallback);
  const width = () => numberIn(spec.width, DEFAULT_STROKE, 0.5, MAX_STROKE, "width");
  switch (spec.type) {
    case "bold_arrow": {
      const bend = spec.bend === undefined ? 0 : numberIn(spec.bend, 0, -MAX_BEND, MAX_BEND, "bend");
      return { id, kind: "bigarrow", from: checkPoint(spec.from, page, "from"), to: checkPoint(spec.to, page, "to"), color: color(RED), width: width(), ...(bend ? { bend } : {}) };
    }
    case "bent_arrow":
      return { id, kind: "elbow", from: checkPoint(spec.from, page, "from"), to: checkPoint(spec.to, page, "to"), color: color(RED), width: width() };
    case "number": {
      const d = numberIn(spec.size, DEFAULT_TEXT_SIZE, MIN_TEXT_SIZE, MAX_TEXT_SIZE, "size") * 1.7;
      const at = checkPoint(spec.at, page, "at");
      const number = numberIn(spec.number, 1, 0, 999, "number");
      if (!Number.isInteger(number)) throw new ToolError("number must be a whole number");
      return { id, kind: "badge", rect: checkRect({ x: at.x - d / 2, y: at.y - d / 2, width: d, height: d }, page), number, color: color(RED) };
    }
    case "callout":
      return {
        id, kind: "callout", rect: checkRect(spec.rect, page), anchor: checkPoint(spec.at, page, "at"),
        text: checkText(spec.text, "text", MAX_MARK_TEXT), size: numberIn(spec.size, DEFAULT_TEXT_SIZE, MIN_TEXT_SIZE, MAX_TEXT_SIZE, "size"), color: color(RED),
      };
    case "content_eraser":
      return { id, kind: "paper", rect: checkRect(spec.rect, page), color: color(WHITE) };
    case "mosaic": {
      if (spec.effect !== undefined && spec.effect !== "pixelate" && spec.effect !== "blur") throw new ToolError('effect must be "pixelate" or "blur"');
      const strength = numberIn(spec.strength, DEFAULT_MOSAIC_STRENGTH, 2, MAX_MOSAIC_STRENGTH, "strength");
      return { id, kind: "mosaic", rect: checkRect(spec.rect, page), effect: spec.effect ?? "pixelate", strength };
    }
    case "spotlight":
      return { id, kind: "spotlight", rect: checkRect(spec.rect, page), round: spec.round === true };
    case "magnifier":
      return { id, kind: "magnifier", rect: checkRect(spec.rect, page), zoom: numberIn(spec.zoom, DEFAULT_ZOOM, 1, MAX_ZOOM, "zoom"), color: color(RED), width: width() };
    default:
      return null;
  }
}

/** One mark from the assistant's description. */
function markFrom(spec: Args, page: PageRef): Mark {
  const id = newMarkId();
  const extra = extraMarkFrom(spec, page, id);
  if (extra) return extra;
  const stroke = () => ({ color: parseColor(spec.color, RED), width: numberIn(spec.width, DEFAULT_STROKE, 0.5, MAX_STROKE, "width") });
  switch (spec.type) {
    case "text":
      return {
        id, kind: "text", rect: checkRect(spec.rect, page), text: checkText(spec.text, "text", MAX_MARK_TEXT),
        size: numberIn(spec.size, DEFAULT_TEXT_SIZE, MIN_TEXT_SIZE, MAX_TEXT_SIZE, "size"), color: parseColor(spec.color, BLACK), ...turnOf(page),
        ...(spec.filled === true ? { filled: true as const } : {}),
      };
    case "highlight":
      return { id, kind: "highlight", rect: checkRect(spec.rect, page), color: parseColor(spec.color, YELLOW) };
    case "note":
      return { id, kind: "note", at: checkPoint(spec.at, page, "at"), text: checkText(spec.text, "text", MAX_MARK_TEXT) };
    case "rect":
    case "ellipse": {
      const box = { id, kind: spec.type, rect: checkRect(spec.rect, page), ...stroke(), fill: spec.fill === undefined ? null : parseColor(spec.fill, BLACK) } as const;
      const radius = numberIn(spec.radius, 0, 0, MAX_RADIUS, "radius");
      return spec.type === "rect" && radius > 0 ? { ...box, radius } : box;
    }
    case "line":
    case "arrow":
      return { id, kind: spec.type, from: checkPoint(spec.from, page, "from"), to: checkPoint(spec.to, page, "to"), ...stroke() };
    case "whiteout":
      return { id, kind: "whiteout", rect: checkRect(spec.rect, page) };
    case "sign_here":
      return { id, kind: "signhere", rect: fixedSizeRect(spec, page, SIGN_HERE_SIZE), ...turnOf(page) };
    default:
      throw new ToolError(
        "type must be text, callout, highlight, note, rect, ellipse, line, arrow, bold_arrow, bent_arrow, number, whiteout, content_eraser, mosaic, spotlight, magnifier or sign_here",
      );
  }
}

async function addMarks(ctx: McpContext, args: Args) {
  const page = pickPage(ctx, args.page);
  const specs = args.marks;
  if (!Array.isArray(specs) || specs.length === 0) throw new ToolError("marks must be a list");
  if (specs.length > MAX_MARKS_PER_CALL) throw new ToolError(`add at most ${MAX_MARKS_PER_CALL} marks at a time`);
  const added = specs.map((s, i) => {
    if (typeof s !== "object" || s === null) throw new ToolError(`mark ${i + 1} must be an object`);
    try {
      return markFrom(s as Args, page);
    } catch (err) {
      throw new ToolError(`mark ${i + 1}: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
  await ctx.markPage(page.key, (marks) => [...marks, ...added]);
  return { added: added.length, ids: added.map((m) => m.id) };
}

const TYPE_NAMES: Partial<Record<Mark["kind"], string>> = {
  signhere: "sign_here", image: "picture", erase: "eraser", bigarrow: "bold_arrow", elbow: "bent_arrow", badge: "number", paper: "content_eraser",
};

function describe(m: Mark) {
  const b = markBounds(m);
  const text = m.kind === "text" || m.kind === "note" || m.kind === "callout" ? { text: m.text } : m.kind === "badge" ? { number: m.number } : {};
  return { id: m.id, type: TYPE_NAMES[m.kind] ?? m.kind, x: round(b.x), y: round(b.y), width: round(b.width), height: round(b.height), ...text };
}

function listMarks(ctx: McpContext, args: Args) {
  const pages = pickPages(ctx, args.pages, true).filter((p) => (p.marks?.length ?? 0) > 0);
  return { pages: pages.map((p) => ({ page: numberOf(ctx, p), marks: (p.marks ?? []).map(describe) })) };
}

async function removeMarks(ctx: McpContext, args: Args) {
  const page = pickPage(ctx, args.page);
  const have = page.marks ?? [];
  if (args.ids === undefined) {
    await ctx.markPage(page.key, () => []);
    return { removed: have.length };
  }
  if (!Array.isArray(args.ids) || args.ids.length === 0) throw new ToolError("ids must be a list of mark ids from list_marks");
  const ids = new Set(args.ids);
  const unknown = [...ids].filter((id) => !have.some((m) => m.id === id));
  if (unknown.length > 0) throw new ToolError(`page ${numberOf(ctx, page)} has no mark ${String(unknown[0])}`);
  await ctx.markPage(page.key, (marks) => marks.filter((m) => !ids.has(m.id)));
  return { removed: ids.size };
}

async function placeStamp(ctx: McpContext, args: Args) {
  const page = pickPage(ctx, args.page);
  const name = checkText(args.stamp, "stamp", 200);
  const stamp = ctx.stamps().find((s) => s.name === name || s.id === name);
  if (!stamp) throw new ToolError(`no saved stamp named ${name}; list_stamps shows them`);
  const width = numberIn(args.width, DEFAULT_STAMP_WIDTH, 10, page.width, "width");
  const rect = checkRect({ ...checkPoint(args.at, page, "at"), width, height: width / stamp.aspect }, page);
  const asset = await ctx.stampAsset(stamp.id);
  const mark: Mark = { id: newMarkId(), kind: "image", rect, asset, signed: true, ...turnOf(page) };
  await ctx.markPage(page.key, (marks) => [...marks, mark]);
  return { added: 1, id: mark.id };
}

export const MARK_TOOLS: Record<string, Tool> = {
  add_marks: addMarks,
  list_marks: async (ctx, args) => listMarks(ctx, args),
  remove_marks: removeMarks,
  list_stamps: async (ctx) => ({ stamps: ctx.stamps().map((s) => ({ name: s.name, aspect: round(s.aspect) })) }),
  place_stamp: placeStamp,
};
