// Parsing page ranges like "1-3, 5, 8-" for splitting.
// Each comma-separated group becomes one output file.

export type RangeGroup = { label: string; indices: number[] };

export type RangeResult =
  | { ok: true; groups: RangeGroup[] }
  | { ok: false; error: "empty" | "syntax" | "out-of-range" | "reversed"; part: string };

const PART = /^(\d+)?\s*(-)?\s*(\d+)?$/;

function span(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
}

/** Parses 1-based ranges against `pageCount`. Returns 0-based indices. */
export function parseRanges(input: string, pageCount: number): RangeResult {
  const parts = input
    .split(/[,，]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (parts.length === 0) return { ok: false, error: "empty", part: "" };

  const groups: RangeGroup[] = [];
  for (const part of parts) {
    const m = PART.exec(part);
    if (!m || (!m[1] && !m[3])) return { ok: false, error: "syntax", part };
    const [, a, dash, b] = m;
    const from = a ? Number(a) : 1;
    const to = dash ? (b ? Number(b) : pageCount) : from;
    if (!dash && b) return { ok: false, error: "syntax", part };
    if (from < 1 || to > pageCount || from > pageCount) return { ok: false, error: "out-of-range", part };
    if (from > to) return { ok: false, error: "reversed", part };
    groups.push({ label: from === to ? `${from}` : `${from}-${to}`, indices: span(from, to) });
  }
  return { ok: true, groups };
}

/** Splits `pageCount` pages into groups of `size` (last one may be shorter). */
export function chunkEvery(pageCount: number, size: number): RangeGroup[] {
  if (!Number.isInteger(size) || size < 1) return [];
  const groups: RangeGroup[] = [];
  for (let start = 1; start <= pageCount; start += size) {
    const end = Math.min(start + size - 1, pageCount);
    groups.push({ label: start === end ? `${start}` : `${start}-${end}`, indices: span(start, end) });
  }
  return groups;
}
