// The fonts of rewritten lines (M7), read once and handed to the PDF worker
// when a save has rewritten lines: the bundled Nanum fonts, and Google Fonts
// families the person picked (downloaded by the app once, then kept).
import sansUrl from "../assets/fonts/NanumGothic.otf?url";
import serifUrl from "../assets/fonts/NanumMyeongjo.otf?url";
import { fontCoverage, type Coverage } from "../model/font-cmap";
import { parseWebFont } from "../model/web-font";
import type { PageRef } from "../model/pages";
import { fontAsset, usedFonts, webFamily, type FontFamily } from "../model/text-edit";
import { googleFontFile, googleFontsList, type GoogleFont } from "./files";

const URLS = { sans: sansUrl, serif: serifUrl } as const;
const loaded = new Map<FontFamily, Promise<Uint8Array>>();

async function load(family: FontFamily): Promise<Uint8Array> {
  const web = webFamily(family);
  if (web !== null) {
    const { family: name, weight } = parseWebFont(web);
    return googleFontFile(name, weight);
  }
  const res = await fetch(URLS[family as keyof typeof URLS]);
  if (!res.ok) throw new Error(`Could not read the ${family} font (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

function fontBytes(family: FontFamily): Promise<Uint8Array> {
  let bytes = loaded.get(family);
  if (!bytes) {
    // A failed read is not kept, so the next save tries again.
    bytes = load(family).catch((err: unknown) => {
      loaded.delete(family);
      throw err;
    });
    loaded.set(family, bytes);
  }
  return bytes;
}

/** Font bytes, by asset id, for the substitute fonts the pages' edits use. */
export async function fontsFor(pages: readonly PageRef[]): Promise<Record<string, Uint8Array>> {
  const families = [...usedFonts(pages)];
  const bytes = await Promise.all(families.map(fontBytes));
  return Object.fromEntries(families.map((f, k) => [fontAsset(f), bytes[k]]));
}

/** The CSS family a downloaded Google font is shown under on screen. */
export const webFontCss = (family: string) => `"PDFiner Web ${family.replace(/"/g, "")}"`;
const faces = new Map<string, Promise<void>>();

/** Makes a Google font usable on screen (downloading it if needed); resolves once it is. */
export function loadWebFontFace(family: string): Promise<void> {
  let ready = faces.get(family);
  if (!ready) {
    ready = fontBytes(`web:${family}`)
      .then(async (bytes) => {
        const face = new FontFace(webFontCss(family).slice(1, -1), bytes.slice().buffer);
        document.fonts.add(await face.load());
      })
      .catch((err: unknown) => {
        faces.delete(family);
        throw err;
      });
    faces.set(family, ready);
  }
  return ready;
}

const coverages = new Map<string, Promise<Coverage>>();

/** The characters a Google font can draw (downloading it if needed). */
export function webFontCoverage(family: string): Promise<Coverage> {
  let coverage = coverages.get(family);
  if (!coverage) {
    coverage = fontBytes(`web:${family}`)
      .then(fontCoverage)
      .catch((err: unknown) => {
        coverages.delete(family);
        throw err;
      });
    coverages.set(family, coverage);
  }
  return coverage;
}

let fontList: Promise<readonly GoogleFont[]> | null = null;

/** The weights a Google Fonts family has, lightest first (just regular when the list cannot be read). */
export async function familyWeights(family: string): Promise<readonly number[]> {
  fontList ??= googleFontsList().catch((err: unknown) => {
    fontList = null;
    throw err;
  });
  const found = (await fontList).find((f) => f.family === family);
  return found?.weights ?? [400];
}
