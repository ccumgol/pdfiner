// Shared parts of the MCP tools: what a tool may use in the app, and checks
// for the arguments the AI assistant sends. Pages are named by their 1-based
// position in the page list; places on a page are points from the top-left
// corner of the unturned, uncropped page (the space get_status sizes use).
import type { PageRect } from "../engine/pdf-ops";
import type { FieldInfo } from "../model/forms";
import type { Mark } from "../model/marks";
import type { OcrLine } from "../model/ocr";
import type { PageRef } from "../model/pages";
import type { PageLines } from "../model/text-edit";

export type RenderedPicture = { png: Uint8Array; width: number; height: number };
export type StampInfo = { id: string; name: string; aspect: number };

/** The parts of the app a tool may use (a fake one in tests). */
export type McpContext = {
  pages(): readonly PageRef[];
  fileName(docId: number): string;
  /** The user allowed sending page text and pictures to the assistant. */
  contentAllowed(): boolean;
  open(paths: readonly string[]): Promise<{ added: number; skipped: readonly string[] }>;
  rotate(keys: ReadonlySet<string>, delta: 90 | -90): Promise<void>;
  remove(keys: ReadonlySet<string>): Promise<void>;
  duplicate(keys: ReadonlySet<string>): Promise<void>;
  move(keys: ReadonlySet<string>, beforeKey: string | null): Promise<void>;
  setSkews(angles: ReadonlyMap<string, number>): Promise<void>;
  setCrops(crops: ReadonlyMap<string, PageRect | undefined>): Promise<void>;
  detectSkew(page: PageRef): Promise<number | null>;
  detectContent(page: PageRef): Promise<PageRect | null>;
  /** Lines of the page's own text that can be rewritten, plus recognized ones. */
  textLines(page: PageRef): Promise<PageLines>;
  /** Text the page itself carries (recognized text is on `page.ocr`). */
  pageText(page: PageRef): Promise<readonly OcrLine[]>;
  /** A picture of the page; `asSaved` shows turn and crop, otherwise the unturned whole page. */
  renderPage(page: PageRef, asSaved: boolean, widthPx: number): Promise<RenderedPicture>;
  /** Recognizes text on a page picture; null when the page already has text. */
  recognize(page: PageRef): Promise<readonly OcrLine[] | null>;
  setOcr(found: ReadonlyMap<string, readonly OcrLine[]>): Promise<void>;
  fields(): readonly { docId: number; field: FieldInfo }[];
  fillField(docId: number, name: string, value: string): Promise<void>;
  markPage(key: string, change: (marks: readonly Mark[]) => readonly Mark[]): Promise<void>;
  stamps(): readonly StampInfo[];
  /** Keeps a saved stamp's picture for marks and returns its asset id. */
  stampAsset(id: string): Promise<string>;
  undo(): Promise<void>;
  /** Asks the user, then writes; resolves to the saved path, or null when the user said no. */
  save(path: string, pages: readonly PageRef[], password?: string): Promise<string | null>;
};

export type Args = Record<string, unknown>;
export type Tool = (ctx: McpContext, args: Args) => Promise<unknown>;

export class ToolError extends Error {}

export const round = (v: number) => Math.round(v * 10) / 10;
export const keysOf = (pages: readonly PageRef[]) => new Set(pages.map((p) => p.key));
export const numberOf = (ctx: McpContext, page: PageRef) => ctx.pages().indexOf(page) + 1;

/** Pages named by 1-based numbers; all pages when `optional` and none given. */
export function pickPages(ctx: McpContext, value: unknown, optional = false): PageRef[] {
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

/** One page named by its 1-based number. */
export const pickPage = (ctx: McpContext, value: unknown): PageRef => pickPages(ctx, [value])[0];

const isNum = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

/** A rectangle inside the page, in points. */
export function checkRect(value: unknown, page: PageRef, name = "rect"): PageRect {
  const r = value as Partial<PageRect> | undefined;
  if (!r || ![r.x, r.y, r.width, r.height].every(isNum)) throw new ToolError(`${name} needs x, y, width and height in points`);
  const rect = r as PageRect;
  const fits = rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= page.width + 0.5 && rect.y + rect.height <= page.height + 0.5;
  if (rect.width <= 0 || rect.height <= 0 || !fits) {
    throw new ToolError(`${name} must lie inside the page (${round(page.width)} × ${round(page.height)} points)`);
  }
  return rect;
}

/** A point on the page, in points. */
export function checkPoint(value: unknown, page: PageRef, name: string): { x: number; y: number } {
  const p = value as { x?: unknown; y?: unknown } | undefined;
  if (!p || !isNum(p.x) || !isNum(p.y)) throw new ToolError(`${name} needs x and y in points`);
  if (p.x < 0 || p.y < 0 || p.x > page.width + 0.5 || p.y > page.height + 0.5) throw new ToolError(`${name} must lie on the page`);
  return { x: p.x, y: p.y };
}

/** A non-empty string argument. */
export function checkText(value: unknown, name: string, max: number): string {
  if (typeof value !== "string" || value.trim() === "") throw new ToolError(`${name} must be some text`);
  if (value.length > max) throw new ToolError(`${name} is too long (at most ${max} characters)`);
  return value;
}
