// Stamps: pictures kept on this computer to put on pages again and again,
// such as a signature scan or an organization's logo. Stored as data URLs
// (PNG keeps a see-through background) in the browser storage.
import { newMarkId } from "./marks";
import { loadList, storeList } from "./stored-list";

export type Stamp = {
  readonly id: string;
  readonly name: string;
  readonly dataUrl: string;
  /** Width / height. */
  readonly aspect: number;
};

const STORAGE_KEY = "pdfiner.stamps";
const MAX_SAVED = 30;
const MAX_NAME = 60;
/** Pixels this light count as paper when making the background see-through. */
const PAPER = 235;
/** Below this they are fully ink; in between they fade. */
const INK = 175;

export const newStamp = (name: string, dataUrl: string, aspect: number): Stamp => ({ id: newMarkId(), name, dataUrl, aspect });

/** "Church Logo.png" -> "Church Logo". */
export function stampName(fileName: string): string {
  const name = fileName.replace(/\.[a-z0-9]+$/i, "").trim().slice(0, MAX_NAME);
  return name || "Stamp";
}

const isStamp = (v: unknown): v is Stamp => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.id === "string" &&
    typeof s.name === "string" &&
    typeof s.aspect === "number" &&
    s.aspect > 0 &&
    typeof s.dataUrl === "string" &&
    /^data:image\/(png|jpeg);base64,/.test(s.dataUrl)
  );
};

export const loadStamps = (storage: Pick<Storage, "getItem">): Stamp[] => loadList(storage, STORAGE_KEY, isStamp);
export const storeStamps = (storage: Pick<Storage, "setItem">, list: readonly Stamp[]): boolean =>
  storeList(storage, STORAGE_KEY, list);

export const withStamp = (list: readonly Stamp[], stamp: Stamp): Stamp[] => [stamp, ...list].slice(0, MAX_SAVED);
export const withoutStamp = (list: readonly Stamp[], id: string): Stamp[] => list.filter((s) => s.id !== id);

/** The list with stamp `id` renamed; a blank name keeps the old one. */
export function renamed(list: readonly Stamp[], id: string, name: string): Stamp[] {
  const clean = name.trim().slice(0, MAX_NAME);
  return clean ? list.map((s) => (s.id === id ? { ...s, name: clean } : s)) : [...list];
}

/**
 * RGBA pixels with the paper made see-through: near-white pixels vanish,
 * light grey ones fade, ink stays. Returns a new array.
 */
export function whiteToAlpha(rgba: Uint8ClampedArray): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < out.length; i += 4) {
    const light = Math.min(out[i], out[i + 1], out[i + 2]);
    if (light >= PAPER) out[i + 3] = 0;
    else if (light > INK) out[i + 3] = Math.round((out[i + 3] * (PAPER - light)) / (PAPER - INK));
  }
  return out;
}
