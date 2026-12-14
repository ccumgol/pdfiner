// Which characters a TrueType/OpenType font can draw, read from its "cmap"
// table, so a line in a Google font can say while it is typed which letters
// the font lacks (they would make the line fall back to the built-in font).

/** Inclusive code point ranges, sorted by start. */
export type Coverage = readonly (readonly [number, number])[];

export class FontFormatError extends Error {}

const TAG_CMAP = "cmap";
const TABLE_RECORD_BYTES = 16;
const ENCODING_RECORD_BYTES = 8;

function tableOffset(view: DataView, tag: string): number {
  const count = view.getUint16(4);
  for (let k = 0; k < count; k++) {
    const at = 12 + k * TABLE_RECORD_BYTES;
    const name = String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3));
    if (name === tag) return view.getUint32(at + 8);
  }
  throw new FontFormatError(`The font has no ${tag} table`);
}

/** Format 4 (the Basic Multilingual Plane): segments of codes; a segment may still map some codes to glyph 0. */
function format4(view: DataView, at: number): [number, number][] {
  const segX2 = view.getUint16(at + 6);
  const ends = at + 14;
  const starts = ends + segX2 + 2;
  const deltas = starts + segX2;
  const rangeOffsets = deltas + segX2;
  const out: [number, number][] = [];
  for (let s = 0; s < segX2; s += 2) {
    const end = view.getUint16(ends + s);
    const start = view.getUint16(starts + s);
    if (start === 0xffff) continue;
    const delta = view.getInt16(deltas + s);
    const ro = view.getUint16(rangeOffsets + s);
    if (ro === 0) {
      // Only codes whose glyph id works out to 0 are missing; that is rare, so check each.
      pushEach(out, start, end, (c) => (c + delta) & 0xffff);
    } else {
      pushEach(out, start, end, (c) => view.getUint16(rangeOffsets + s + ro + (c - start) * 2));
    }
  }
  return out;
}

function pushEach(out: [number, number][], start: number, end: number, glyphOf: (code: number) => number): void {
  for (let c = start; c <= end; c++) {
    if (glyphOf(c) === 0) continue;
    const last = out[out.length - 1];
    if (last && last[1] === c - 1) last[1] = c;
    else out.push([c, c]);
  }
}

/** Format 12 (all planes): groups of consecutive codes. */
function format12(view: DataView, at: number): [number, number][] {
  const groups = view.getUint32(at + 12);
  const out: [number, number][] = [];
  for (let g = 0; g < groups; g++) {
    const rec = at + 16 + g * 12;
    out.push([view.getUint32(rec), view.getUint32(rec + 4)]);
  }
  return out;
}

/** The characters the font maps to a glyph. Throws FontFormatError for a font it cannot read. */
export function fontCoverage(bytes: Uint8Array): Coverage {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const cmap = tableOffset(view, TAG_CMAP);
    const subtables = view.getUint16(cmap + 2);
    let best: { format: number; at: number } | null = null;
    for (let k = 0; k < subtables; k++) {
      const rec = cmap + 4 + k * ENCODING_RECORD_BYTES;
      const at = cmap + view.getUint32(rec + 4);
      const format = view.getUint16(at);
      // Unicode tables: prefer the full one (12) over the BMP one (4).
      if (format === 12 || (format === 4 && !best)) best = { format, at };
    }
    if (!best) throw new FontFormatError("The font has no Unicode character map");
    const ranges = best.format === 12 ? format12(view, best.at) : format4(view, best.at);
    return ranges.sort((a, b) => a[0] - b[0]);
  } catch (err) {
    if (err instanceof FontFormatError) throw err;
    throw new FontFormatError("The font file is damaged", { cause: err });
  }
}

function covers(coverage: Coverage, code: number): boolean {
  let lo = 0;
  let hi = coverage.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [start, end] = coverage[mid];
    if (code < start) hi = mid - 1;
    else if (code > end) lo = mid + 1;
    else return true;
  }
  return false;
}

/** Characters of `text` the font cannot draw (spaces and line breaks never count). */
export function lackedChars(text: string, coverage: Coverage): string[] {
  const chars = new Set(text.normalize("NFKC"));
  return [...chars].filter((ch) => ch.trim() !== "" && !covers(coverage, ch.codePointAt(0) ?? 0));
}
