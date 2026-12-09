// The bundled substitute fonts (M7), read once and handed to the PDF worker
// when a save has rewritten lines. They ship inside the app, so nothing is
// downloaded.
import sansUrl from "../assets/fonts/NanumGothic.otf?url";
import serifUrl from "../assets/fonts/NanumMyeongjo.otf?url";
import type { PageRef } from "../model/pages";
import { fontAsset, usedFonts, type FontFamily } from "../model/text-edit";

const URLS: Record<FontFamily, string> = { sans: sansUrl, serif: serifUrl };
const loaded = new Map<FontFamily, Promise<Uint8Array>>();

async function load(family: FontFamily): Promise<Uint8Array> {
  const res = await fetch(URLS[family]);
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
