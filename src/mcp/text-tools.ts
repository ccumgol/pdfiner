// The MCP tool that rewrites the page's own text (M7 "Edit text"): lines
// holding `find` get `find` replaced and are saved the way the Edit text
// tool saves them (old line removed, new text in the line's own font when
// it has every character, otherwise the built-in font).
import { hexToRgb, newMarkId, type EditTextMark, type Mark, type Rgb } from "../model/marks";
import type { PageRef } from "../model/pages";
import { newEditTextMark, sameArea, type PageLines, type TextLine } from "../model/text-edit";
import { checkText, numberOf, pickPage, ToolError, type Args, type McpContext, type Tool } from "./tool-kit";

const MAX_FIND = 200;
const MAX_REPLACE = 500;
const MAX_LINES = 50;
const WHITE: Rgb = [1, 1, 1];

function paperOf(value: unknown): Rgb {
  if (value === undefined) return WHITE;
  if (typeof value !== "string" || !/^#[0-9a-fA-F]{6}$/.test(value)) throw new ToolError("paper_color must look like #f4f1e8");
  return hexToRgb(value);
}

/** The line's edit: the one already there (its current text), or a new one. */
function editFor(marks: readonly Mark[], line: TextLine, found: PageLines, paper: Rgb): EditTextMark {
  const existing = marks.find((m): m is EditTextMark => m.kind === "edittext" && sameArea(m.rect, line.rect));
  return existing ?? newEditTextMark(newMarkId(), line, found, paper);
}

/** Replaces each found line's edit, or adds it. */
function withEdits(marks: readonly Mark[], edits: readonly EditTextMark[]): Mark[] {
  const byId = new Map(edits.map((e) => [e.id, e]));
  const kept = marks.map((m) => byId.get(m.id) ?? m);
  const added = edits.filter((e) => !marks.some((m) => m.id === e.id));
  return [...kept, ...added];
}

async function replaceText(ctx: McpContext, args: Args) {
  const page: PageRef = pickPage(ctx, args.page);
  const find = checkText(args.find, "find", MAX_FIND);
  if (typeof args.replace !== "string" || args.replace.length > MAX_REPLACE) throw new ToolError(`replace must be text of at most ${MAX_REPLACE} characters (it may be empty)`);
  const replace = args.replace;
  const paper = paperOf(args.paper_color);
  const found = await ctx.textLines(page);
  const marks = page.marks ?? [];
  const edits = found.lines
    .map((line) => ({ line, edit: editFor(marks, line, found, paper) }))
    .filter(({ edit }) => edit.text.includes(find))
    .map(({ edit }) => ({ ...edit, text: edit.text.split(find).join(replace) }));
  if (edits.length === 0) throw new ToolError(`page ${numberOf(ctx, page)} has no line of its own text with "${find}" (find_text shows the lines; text inside pictures needs run_ocr first)`);
  if (edits.length > MAX_LINES) throw new ToolError(`"${find}" is on ${edits.length} lines; narrow it down (at most ${MAX_LINES} at a time)`);
  const number = numberOf(ctx, page); // before the edit replaces the page object
  await ctx.markPage(page.key, (current) => withEdits(current, edits));
  return { page: number, changed: edits.map((e) => ({ before: e.original, after: e.text })) };
}

export const TEXT_TOOLS: Record<string, Tool> = { replace_text: replaceText };
