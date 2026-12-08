// What each MCP tool does to the open workspace. The AI assistant names
// pages by their 1-based position in the page list. Only file names, page
// sizes and settings go back; never page text or pictures.
import type { PageRect } from "../engine/pdf-ops";
import type { PageRef } from "../model/pages";

/** The parts of the app a tool may use (a fake one in tests). */
export type McpContext = {
  pages(): readonly PageRef[];
  fileName(docId: number): string;
  open(paths: readonly string[]): Promise<{ added: number; skipped: readonly string[] }>;
  rotate(keys: ReadonlySet<string>, delta: 90 | -90): Promise<void>;
  remove(keys: ReadonlySet<string>): Promise<void>;
  move(keys: ReadonlySet<string>, beforeKey: string | null): Promise<void>;
  setSkews(angles: ReadonlyMap<string, number>): Promise<void>;
  setCrops(crops: ReadonlyMap<string, PageRect | undefined>): Promise<void>;
  detectSkew(page: PageRef): Promise<number | null>;
  detectContent(page: PageRef): Promise<PageRect | null>;
  undo(): Promise<void>;
  /** Asks the user, then writes; resolves to the saved path, or null when the user said no. */
  save(path: string, pages: readonly PageRef[]): Promise<string | null>;
};

type Args = Record<string, unknown>;

export class ToolError extends Error {}

const DEFAULT_MARGIN_PT = 18;
const MAX_MARGIN_PT = 144;

/** Pages named by 1-based numbers; all pages when `optional` and none given. */
function pickPages(ctx: McpContext, value: unknown, optional = false): PageRef[] {
  const pages = ctx.pages();
  if (value === undefined && optional) return [...pages];
  if (!Array.isArray(value) || value.length === 0) throw new ToolError("pages must be a list of page numbers");
  const picked = new Set<number>();
  for (const n of value) {
    if (!Number.isInteger(n) || n < 1 || n > pages.length) {
      throw new ToolError(`page ${String(n)} does not exist; there are ${pages.length} pages`);
    }
    picked.add(n);
  }
  return [...picked].sort((a, b) => a - b).map((n) => pages[n - 1]);
}

const keysOf = (pages: readonly PageRef[]) => new Set(pages.map((p) => p.key));
const round = (v: number) => Math.round(v * 10) / 10;

function status(ctx: McpContext) {
  const pages = ctx.pages();
  const files = [...new Set(pages.map((p) => p.docId))].map((id) => ctx.fileName(id));
  return {
    files,
    pageCount: pages.length,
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
  const [before] = pickPages(ctx, [args.before]);
  if (moving.some((p) => p.key === before.key)) throw new ToolError("before must be a page that is not moved");
  await ctx.move(keysOf(moving), before.key);
  return { moved: moving.length };
}

async function deskew(ctx: McpContext, args: Args) {
  const angles = new Map<string, number>();
  const unmeasured: number[] = [];
  const all = ctx.pages();
  for (const page of pickPages(ctx, args.pages, true)) {
    const degrees = await ctx.detectSkew(page);
    if (degrees === null) unmeasured.push(all.indexOf(page) + 1);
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
  const all = ctx.pages();
  for (const page of pickPages(ctx, args.pages, true)) {
    const content = await ctx.detectContent(page);
    if (content) crops.set(page.key, withMargin(content, margin, page));
    else blank.push(all.indexOf(page) + 1);
  }
  if (crops.size > 0) await ctx.setCrops(crops);
  return { cropped: crops.size, blankPages: blank };
}

function checkRect(value: unknown, page: PageRef): PageRect {
  const r = value as Partial<PageRect> | undefined;
  const nums = [r?.x, r?.y, r?.width, r?.height];
  if (!r || !nums.every((n) => typeof n === "number" && Number.isFinite(n))) throw new ToolError("rect needs x, y, width and height in points");
  const rect = r as PageRect;
  if (rect.width <= 0 || rect.height <= 0 || rect.x < 0 || rect.y < 0 || rect.x + rect.width > page.width + 0.5 || rect.y + rect.height > page.height + 0.5) {
    throw new ToolError(`rect must lie inside the page (${round(page.width)} × ${round(page.height)} points)`);
  }
  return rect;
}

async function crop(ctx: McpContext, args: Args) {
  const pages = pickPages(ctx, args.pages);
  const crops = new Map<string, PageRect | undefined>(pages.map((p) => [p.key, args.remove === true ? undefined : checkRect(args.rect, p)]));
  await ctx.setCrops(crops);
  return { cropped: args.remove === true ? 0 : crops.size, uncropped: args.remove === true ? crops.size : 0 };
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

async function save(ctx: McpContext, args: Args) {
  if (typeof args.path !== "string" || args.path === "") throw new ToolError("path is needed");
  const pages = pickPages(ctx, args.pages, true);
  if (pages.length === 0) throw new ToolError("there are no pages to save");
  const saved = await ctx.save(args.path, pages);
  if (saved === null) throw new ToolError("the user did not allow saving this file");
  return { saved, pages: pages.length };
}

const TOOLS: Record<string, (ctx: McpContext, args: Args) => Promise<unknown>> = {
  get_status: async (ctx) => status(ctx),
  open_pdf: open,
  rotate_pages: rotate,
  delete_pages: async (ctx, args) => {
    const keys = keysOf(pickPages(ctx, args.pages));
    if (keys.size === ctx.pages().length) throw new ToolError("cannot delete every page");
    await ctx.remove(keys);
    return { deleted: keys.size, pageCount: ctx.pages().length - keys.size };
  },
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

/** Runs one tool; ToolError messages are meant for the assistant. */
export async function runTool(ctx: McpContext, tool: string, args: unknown): Promise<unknown> {
  const run = TOOLS[tool];
  if (!run) throw new ToolError(`unknown tool ${tool}`);
  const given = typeof args === "object" && args !== null ? (args as Args) : {};
  if (tool !== "get_status" && tool !== "open_pdf" && ctx.pages().length === 0) {
    throw new ToolError("no PDF is open; use open_pdf first");
  }
  return run(ctx, given);
}
