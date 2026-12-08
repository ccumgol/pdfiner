// MCP tools that change pages as a whole: open (merge), turn, delete,
// duplicate, move, straighten, crop, undo and save (split by saving parts).
import type { PageRect } from "../engine/pdf-ops";
import type { PageRef } from "../model/pages";
import { checkRect, keysOf, numberOf, pickPage, pickPages, round, ToolError, type Args, type McpContext, type Tool } from "./tool-kit";

const DEFAULT_MARGIN_PT = 18;
const MAX_MARGIN_PT = 144;
const MAX_PASSWORD = 128;

function status(ctx: McpContext) {
  const pages = ctx.pages();
  const files = [...new Set(pages.map((p) => p.docId))].map((id) => ctx.fileName(id));
  return {
    files,
    pageCount: pages.length,
    readingAllowed: ctx.contentAllowed(),
    formFields: ctx.fields().length,
    pages: pages.map((p, i) => ({
      page: i + 1,
      file: ctx.fileName(p.docId),
      sourcePage: p.srcIndex + 1,
      width: round(p.width),
      height: round(p.height),
      rotation: p.rotation,
      ...(p.crop ? { crop: { x: round(p.crop.x), y: round(p.crop.y), width: round(p.crop.width), height: round(p.crop.height) } } : {}),
      ...(p.skew ? { deskew: round(p.skew) } : {}),
      marks: p.marks?.length ?? 0,
      ...(p.ocr ? { recognizedLines: p.ocr.length } : {}),
    })),
  };
}

async function rotate(ctx: McpContext, args: Args) {
  const keys = keysOf(pickPages(ctx, args.pages));
  const turns = { 90: [90], 180: [90, 90], 270: [-90] } as const;
  const steps = turns[args.degrees as 90 | 180 | 270];
  if (!steps) throw new ToolError("degrees must be 90, 180 or 270");
  for (const delta of steps) await ctx.rotate(keys, delta);
  return { rotated: keys.size };
}

async function move(ctx: McpContext, args: Args) {
  const moving = pickPages(ctx, args.pages);
  if (args.before === undefined) {
    await ctx.move(keysOf(moving), null);
    return { moved: moving.length };
  }
  const before = pickPage(ctx, args.before);
  if (moving.some((p) => p.key === before.key)) throw new ToolError("before must be a page that is not moved");
  await ctx.move(keysOf(moving), before.key);
  return { moved: moving.length };
}

async function deskew(ctx: McpContext, args: Args) {
  const angles = new Map<string, number>();
  const unmeasured: number[] = [];
  for (const page of pickPages(ctx, args.pages, true)) {
    const degrees = await ctx.detectSkew(page);
    if (degrees === null) unmeasured.push(numberOf(ctx, page));
    else angles.set(page.key, degrees);
  }
  if (angles.size > 0) await ctx.setSkews(angles);
  return { straightened: angles.size, notMeasured: unmeasured };
}

/** `rect` grown by `margin` on every side, kept inside the page. */
export function withMargin(rect: PageRect, margin: number, page: { width: number; height: number }): PageRect {
  const x = Math.max(0, rect.x - margin);
  const y = Math.max(0, rect.y - margin);
  return {
    x,
    y,
    width: Math.min(page.width, rect.x + rect.width + margin) - x,
    height: Math.min(page.height, rect.y + rect.height + margin) - y,
  };
}

async function cropToContent(ctx: McpContext, args: Args) {
  const margin = args.margin === undefined ? DEFAULT_MARGIN_PT : Number(args.margin);
  if (!(margin >= 0 && margin <= MAX_MARGIN_PT)) throw new ToolError(`margin must be 0 to ${MAX_MARGIN_PT} points`);
  const crops = new Map<string, PageRect>();
  const blank: number[] = [];
  for (const page of pickPages(ctx, args.pages, true)) {
    const content = await ctx.detectContent(page);
    if (content) crops.set(page.key, withMargin(content, margin, page));
    else blank.push(numberOf(ctx, page));
  }
  if (crops.size > 0) await ctx.setCrops(crops);
  return { cropped: crops.size, blankPages: blank };
}

async function crop(ctx: McpContext, args: Args) {
  const pages = pickPages(ctx, args.pages);
  const removing = args.remove === true;
  const crops = new Map<string, PageRect | undefined>(pages.map((p) => [p.key, removing ? undefined : checkRect(args.rect, p)]));
  await ctx.setCrops(crops);
  return { cropped: removing ? 0 : crops.size, uncropped: removing ? crops.size : 0 };
}

async function open(ctx: McpContext, args: Args) {
  const paths = args.paths;
  if (!Array.isArray(paths) || paths.length === 0 || !paths.every((p) => typeof p === "string")) {
    throw new ToolError("paths must be a list of file paths");
  }
  const before = ctx.pages().length;
  const { added, skipped } = await ctx.open(paths);
  return { addedPages: added, skipped, pageCount: before + added };
}

function checkPassword(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value === "" || value.length > MAX_PASSWORD) throw new ToolError("password must be 1 to 128 characters");
  return value;
}

async function save(ctx: McpContext, args: Args) {
  if (typeof args.path !== "string" || args.path === "") throw new ToolError("path is needed");
  const password = checkPassword(args.password);
  const pages = pickPages(ctx, args.pages, true);
  if (pages.length === 0) throw new ToolError("there are no pages to save");
  const saved = await ctx.save(args.path, pages, password);
  if (saved === null) throw new ToolError("the user did not allow saving this file");
  return { saved, pages: pages.length, protected: password !== undefined };
}

async function remove(ctx: McpContext, args: Args) {
  const keys = keysOf(pickPages(ctx, args.pages));
  if (keys.size === ctx.pages().length) throw new ToolError("cannot delete every page");
  await ctx.remove(keys);
  return { deleted: keys.size, pageCount: ctx.pages().length - keys.size };
}

async function duplicate(ctx: McpContext, args: Args) {
  const pages: PageRef[] = pickPages(ctx, args.pages);
  await ctx.duplicate(keysOf(pages));
  return { duplicated: pages.length, pageCount: ctx.pages().length + pages.length };
}

export const PAGE_TOOLS: Record<string, Tool> = {
  get_status: async (ctx) => status(ctx),
  open_pdf: open,
  rotate_pages: rotate,
  delete_pages: remove,
  duplicate_pages: duplicate,
  move_pages: move,
  deskew_pages: deskew,
  crop_to_content: cropToContent,
  crop_pages: crop,
  undo: async (ctx) => {
    await ctx.undo();
    return { undone: true };
  },
  save_pdf: save,
};
