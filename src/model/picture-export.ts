// Options and file names for "Export as Pictures": each page becomes one
// PNG or JPEG file named after the document and the page number.
import type { PictureFormat } from "../engine/picture-file";

export type PictureScope = "all" | "selected" | "current";

export type PictureOptions = {
  readonly scope: PictureScope;
  readonly format: PictureFormat;
  readonly dpi: number;
};

/** Resolutions offered: screen, everyday use, print. */
export const PICTURE_DPIS = [72, 150, 300] as const;

export const DEFAULT_PICTURE_OPTIONS: PictureOptions = { scope: "all", format: "png", dpi: 150 };

const EXTENSION: Record<PictureFormat, string> = { png: "png", jpeg: "jpg" };

/**
 * `주보_p01.png`, `주보_p02.png`, …: page numbers (1-based) padded to the
 * width of the document's page count, so the files sort in page order.
 */
export function pictureFileNames(stem: string, pageNumbers: readonly number[], pageCount: number, format: PictureFormat): string[] {
  const width = String(Math.max(pageCount, 1)).length;
  return pageNumbers.map((n) => `${stem}_p${String(n).padStart(width, "0")}.${EXTENSION[format]}`);
}

/** Positions (0-based) of the pages a scope covers, in document order. */
export function scopeIndices(
  scope: PictureScope,
  keys: readonly string[],
  selected: ReadonlySet<string>,
  currentKey: string | null,
): number[] {
  const all = keys.map((_, i) => i);
  if (scope === "all") return all;
  if (scope === "selected") return all.filter((i) => selected.has(keys[i]));
  return all.filter((i) => keys[i] === currentKey);
}
