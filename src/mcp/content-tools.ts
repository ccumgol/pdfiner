// MCP tools that read what is on pages (text, pictures, form values) or set
// text-like content (recognized text, form values). Tools that send page
// content to the assistant run only when the user allowed it.
import { fieldValue, type FieldInfo } from "../model/forms";
import type { OcrLine } from "../model/ocr";
import type { PageRef } from "../model/pages";
import { checkText, numberOf, pickPage, pickPages, ToolError, type Args, type McpContext, type Tool } from "./tool-kit";

const MAX_TEXT_PAGES = 50;
const MAX_MATCHES = 200;
const DEFAULT_PICTURE_PX = 1000;
const MIN_PICTURE_PX = 200;
const MAX_PICTURE_PX = 2000;
const MAX_QUERY = 200;
const MAX_FIELD_VALUE = 2000;

/** Tools that send page text, pictures or form values to the assistant. */
export const CONTENT_TOOLS: ReadonlySet<string> = new Set(["get_page_text", "find_text", "render_page", "get_form_fields", "list_marks", "replace_text"]);

/** The page's own text, or the text recognized on it. */
async function linesOf(ctx: McpContext, page: PageRef): Promise<{ source: "text" | "recognized" | "none"; lines: readonly OcrLine[] }> {
  const own = await ctx.pageText(page);
  if (own.length > 0) return { source: "text", lines: own };
  if (page.ocr && page.ocr.length > 0) return { source: "recognized", lines: page.ocr };
  return { source: "none", lines: [] };
}

const box = (l: OcrLine) => ({ x: Math.round(l.x), y: Math.round(l.y), width: Math.round(l.w), height: Math.round(l.h) });

async function pageText(ctx: McpContext, args: Args) {
  const pages = pickPages(ctx, args.pages, true);
  if (pages.length > MAX_TEXT_PAGES) throw new ToolError(`ask for at most ${MAX_TEXT_PAGES} pages at a time`);
  const out = [];
  for (const page of pages) {
    const { source, lines } = await linesOf(ctx, page);
    out.push({ page: numberOf(ctx, page), source, text: lines.map((l) => l.text).join("\n"), lines: lines.map((l) => ({ text: l.text, ...box(l) })) });
  }
  return { pages: out };
}

async function findText(ctx: McpContext, args: Args) {
  const query = checkText(args.query, "query", MAX_QUERY).toLocaleLowerCase();
  const matches = [];
  for (const page of pickPages(ctx, args.pages, true)) {
    const { lines } = await linesOf(ctx, page);
    for (const line of lines) {
      if (!line.text.toLocaleLowerCase().includes(query)) continue;
      matches.push({ page: numberOf(ctx, page), line: line.text, ...box(line) });
      if (matches.length >= MAX_MATCHES) return { matches, truncated: true };
    }
  }
  return { matches, truncated: false };
}

/** Base64 without building one huge string argument list. */
export function toBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += CHUNK) binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(binary);
}

async function renderPage(ctx: McpContext, args: Args) {
  const page = pickPage(ctx, args.page);
  const width = args.width === undefined ? DEFAULT_PICTURE_PX : Number(args.width);
  if (!(Number.isInteger(width) && width >= MIN_PICTURE_PX && width <= MAX_PICTURE_PX)) {
    throw new ToolError(`width must be a whole number from ${MIN_PICTURE_PX} to ${MAX_PICTURE_PX} pixels`);
  }
  const asSaved = args.as_saved === true;
  const picture = await ctx.renderPage(page, asSaved, width);
  return {
    image: { base64: toBase64(picture.png), mimeType: "image/png" },
    page: numberOf(ctx, page),
    widthPx: picture.width,
    heightPx: picture.height,
    ...(asSaved ? {} : { pointsPerPixel: Math.round((page.width / picture.width) * 1000) / 1000 }),
  };
}

async function runOcr(ctx: McpContext, args: Args) {
  const found = new Map<string, readonly OcrLine[]>();
  const hadText: number[] = [];
  for (const page of pickPages(ctx, args.pages, true)) {
    const lines = await ctx.recognize(page);
    if (lines === null) hadText.push(numberOf(ctx, page));
    else found.set(page.key, lines);
  }
  if (found.size > 0) await ctx.setOcr(found);
  return { recognizedPages: found.size, lines: [...found.values()].reduce((n, l) => n + l.length, 0), alreadyHadText: hadText };
}

/** Current page numbers showing a field of document `docId`. */
const pagesShowing = (ctx: McpContext, docId: number, field: FieldInfo) =>
  ctx.pages().flatMap((p, i) => (p.docId === docId && p.srcIndex === field.page ? [i + 1] : []));

function formFields(ctx: McpContext) {
  const firstPage = (docId: number) => ctx.pages().find((p) => p.docId === docId);
  const fields = ctx.fields().map(({ docId, field }) => {
    const page = firstPage(docId);
    return {
      file: ctx.fileName(docId),
      name: field.name,
      kind: field.kind,
      value: page ? fieldValue(page, field) : field.value,
      ...(field.options.length > 0 ? { options: field.options } : {}),
      ...(field.onState ? { onValue: field.onState } : {}),
      readOnly: field.readOnly,
      ...(field.maxLen > 0 ? { maxLength: field.maxLen } : {}),
      pages: pagesShowing(ctx, docId, field),
    };
  });
  return { fields };
}

/** The value to store for a field, checked against its kind. */
function valueFor(field: FieldInfo, value: unknown): string {
  if (field.readOnly) throw new ToolError(`field ${field.name} is read-only`);
  if (field.kind === "checkbox" || field.kind === "radio") {
    if (typeof value === "boolean") return value ? (field.onState ?? "Yes") : "Off";
    if (value === "Off" || (typeof value === "string" && value === field.onState)) return value;
    throw new ToolError(`field ${field.name} takes true or false`);
  }
  if (typeof value !== "string" || value.length > MAX_FIELD_VALUE) throw new ToolError(`field ${field.name} takes text`);
  if (field.kind === "choice" && field.options.length > 0 && !field.options.includes(value)) {
    throw new ToolError(`field ${field.name} takes one of: ${field.options.join(", ")}`);
  }
  if (field.maxLen > 0 && value.length > field.maxLen) throw new ToolError(`field ${field.name} takes at most ${field.maxLen} characters`);
  return value;
}

async function fillForm(ctx: McpContext, args: Args) {
  const values = args.values;
  if (typeof values !== "object" || values === null || Array.isArray(values)) throw new ToolError("values must map field names to values");
  const file = typeof args.file === "string" ? args.file : undefined;
  const all = ctx.fields().filter((f) => file === undefined || ctx.fileName(f.docId) === file);
  const changes = Object.entries(values as Args).map(([name, value]) => {
    const matches = all.filter((f) => f.field.name === name);
    if (matches.length === 0) throw new ToolError(`no form field named ${name}`);
    if (new Set(matches.map((m) => m.docId)).size > 1) throw new ToolError(`several files have a field named ${name}; give file`);
    return { docId: matches[0].docId, name, value: valueFor(matches[0].field, value) };
  });
  for (const c of changes) await ctx.fillField(c.docId, c.name, c.value);
  return { filled: changes.length };
}

export const CONTENT_TOOL_SET: Record<string, Tool> = {
  get_page_text: pageText,
  find_text: findText,
  render_page: renderPage,
  run_ocr: runOcr,
  get_form_fields: async (ctx) => formFields(ctx),
  fill_form: fillForm,
};
