// Keeping the page's own font when a line is rewritten (M7-3). A font can be
// reused only for characters it already draws somewhere in the file: its
// ToUnicode map says which codes those are (the engine also checks that each
// glyph is really there). Anything else falls back to the
// bundled substitute font, for the whole line, so a line never mixes fonts.
import type { EditTextMark } from "./marks";

/** Character → the font's code for it, as hex bytes the way content streams write it. */
export type FontCodes = ReadonlyMap<string, string>;

/** The page font a line was drawn in, and every character it can draw. */
export type OriginalFont = { readonly name: string; readonly chars: string };

/** A space the font cannot draw becomes a gap of this many thousandths of an em. */
export const SPACE_GAP = 250;
/** ToUnicode ranges wider than this are ignored (a broken or hostile map). */
const MAX_RANGE = 0x10000;

const HEX = /<([0-9a-fA-F\s]*)>/g;
const hexOf = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** UTF-16BE hex as one character, or null when it is several (a ligature) or empty. */
function charOf(hex: string): string | null {
  const units = hex.match(/.{4}/g)?.map((u) => parseInt(u, 16)) ?? [];
  if (units.length === 0 || hex.length % 4 !== 0) return null;
  const text = String.fromCharCode(...units);
  return [...text].length === 1 ? text : null;
}

const addCode = (out: Map<string, string>, ch: string | null, code: string) => {
  if (ch !== null && !out.has(ch)) out.set(ch, code);
};

function readChars(body: string, out: Map<string, string>): void {
  const hex = [...body.matchAll(HEX)].map((m) => hexOf(m[1]));
  for (let k = 0; k + 1 < hex.length; k += 2) addCode(out, charOf(hex[k + 1]), hex[k]);
}

const codeHex = (n: number, digits: number) => n.toString(16).padStart(digits, "0");

/** One bfrange line: `<lo> <hi> <dst>` (consecutive characters) or `<lo> <hi> [<d0> <d1> …]`. */
function readRange(line: string, out: Map<string, string>): void {
  const list = line.match(/\[([^\]]*)\]/);
  const head = [...(list ? line.slice(0, list.index) : line).matchAll(HEX)].map((m) => hexOf(m[1]));
  if (head.length < 2) return;
  const [lo, hi] = [parseInt(head[0], 16), parseInt(head[1], 16)];
  if (!(hi >= lo) || hi - lo > MAX_RANGE) return;
  const digits = head[0].length;
  if (list) {
    const dsts = [...list[1].matchAll(HEX)].map((m) => hexOf(m[1]));
    dsts.forEach((d, k) => lo + k <= hi && addCode(out, charOf(d), codeHex(lo + k, digits)));
    return;
  }
  const first = charOf(head[2] ?? "");
  const start = first?.codePointAt(0);
  if (start === undefined) return;
  for (let k = 0; k <= hi - lo; k++) addCode(out, String.fromCodePoint(start + k), codeHex(lo + k, digits));
}

const NO_BREAK_SPACE = "\u00a0";

/**
 * Reads a ToUnicode CMap: which code draws each character (the first code
 * wins). Some fonts share one glyph between the space and the no-break space
 * and map it to the latter; that code then writes spaces too.
 */
export function parseToUnicode(cmap: string): FontCodes {
  const out = new Map<string, string>();
  for (const m of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) readChars(m[1], out);
  for (const m of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    m[1].split(/\r?\n/).forEach((line) => readRange(line, out));
  }
  const nbsp = out.get(NO_BREAK_SPACE);
  if (!out.has(" ") && nbsp !== undefined) out.set(" ", nbsp);
  return out;
}

/** Codes of a simple, not embedded font in WinAnsi or Standard encoding: printable ASCII and Latin-1. */
export function latinCodes(): FontCodes {
  const out = new Map<string, string>();
  const add = (from: number, to: number) => {
    for (let c = from; c <= to; c++) out.set(String.fromCharCode(c), codeHex(c, 2));
  };
  add(0x20, 0x7e);
  add(0xa1, 0xff);
  return out;
}

const needed = (text: string) => [...new Set(text.normalize("NFC"))].filter((ch) => ch !== " ");

/** Characters of `text` the font cannot draw (a missing space is allowed: it becomes a gap). */
export function missingChars(text: string, font: OriginalFont): string[] {
  return needed(text).filter((ch) => !font.chars.includes(ch));
}

/** True when the edit is saved in the page's own font. */
export function keepsFont(m: Pick<EditTextMark, "text" | "originalFont" | "keepFont">): boolean {
  if (!m.originalFont || m.keepFont === false) return false;
  return missingChars(m.text, m.originalFont).length === 0;
}

/**
 * A TJ array writing `text` in a reused font. A space the font has no code
 * for is a gap; `null` when some other character is missing.
 */
export function keptTextArray(text: string, codes: FontCodes): string | null {
  const parts: string[] = [];
  let run = "";
  for (const ch of text.normalize("NFC")) {
    const code = codes.get(ch);
    if (code !== undefined) {
      run += code;
      continue;
    }
    if (ch !== " ") return null;
    if (run) parts.push(`<${run}>`);
    parts.push(`-${SPACE_GAP}`);
    run = "";
  }
  if (run) parts.push(`<${run}>`);
  return `[${parts.join(" ")}]`;
}

/** A font's name without the six-letter tag a cut-down font carries (ABCDEF+Gulim → Gulim). */
export const fontLabel = (name: string) => name.replace(/^[A-Z]{6}\+/, "");

/** Every character the codes can draw, as one string (for the screen and the save check). */
export const charsOf = (codes: FontCodes): string => [...codes.keys()].join("");
