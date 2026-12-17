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

export const STAMPS_KEY = "pdfiner.stamps";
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

export const loadStamps = (storage: Pick<Storage, "getItem">): Stamp[] => loadList(storage, STAMPS_KEY, isStamp);
export const storeStamps = (storage: Pick<Storage, "setItem">, list: readonly Stamp[]): boolean =>
  storeList(storage, STAMPS_KEY, list);

export const withStamp = (list: readonly Stamp[], stamp: Stamp): Stamp[] => [stamp, ...list].slice(0, MAX_SAVED);
export const withoutStamp = (list: readonly Stamp[], id: string): Stamp[] => list.filter((s) => s.id !== id);

/** The list with stamp `id` renamed; a blank name keeps the old one. */
export function renamed(list: readonly Stamp[], id: string, name: string): Stamp[] {
  const clean = name.trim().slice(0, MAX_NAME);
  return clean ? list.map((s) => (s.id === id ? { ...s, name: clean } : s)) : [...list];
}

/** The ink starts this much darker than where the paper ends. */
const FADE = PAPER - INK;
/** Edges darker than this are not paper (a dark logo): the usual white level is used. */
const DARKEST_PAPER = 110;
/** Paper in a photo is uneven: this much darker than most of it still counts. */
const PAPER_SLACK = 22;
/** How far the strength slider moves the paper level either way. */
const STRENGTH_RANGE = 70;
/** The middle of the strength slider. */
export const NORMAL_STRENGTH = 50;

const lightOf = (rgba: Uint8ClampedArray, i: number) => Math.min(rgba[i], rgba[i + 1], rgba[i + 2]);

/**
 * How light a pixel must be to count as paper in this picture: read off its
 * edges, so the grey paper of a phone photo goes too. `strength` (0 to 100)
 * removes less or more than that.
 */
export function paperLevel(rgba: Uint8ClampedArray, width: number, height: number, strength = NORMAL_STRENGTH): number {
  const edge: number[] = [];
  const take = (x: number, y: number) => {
    const i = (y * width + x) * 4;
    if (rgba[i + 3] > 0) edge.push(lightOf(rgba, i));
  };
  for (let x = 0; x < width; x++) [0, height - 1].forEach((y) => take(x, y));
  for (let y = 0; y < height; y++) [0, width - 1].forEach((x) => take(x, y));
  const middle = edge.sort((a, b) => a - b)[Math.floor(edge.length / 2)] ?? 255;
  const found = middle < DARKEST_PAPER ? PAPER : Math.min(PAPER, middle - PAPER_SLACK);
  const shift = ((strength - NORMAL_STRENGTH) / NORMAL_STRENGTH) * STRENGTH_RANGE;
  return Math.max(FADE, Math.min(found - shift, 255));
}

/**
 * RGBA pixels with the paper made see-through: pixels as light as `paper`
 * vanish, a little darker ones fade, ink stays. Returns a new array.
 */
export function whiteToAlpha(rgba: Uint8ClampedArray, paper = PAPER): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba);
  const ink = paper - FADE;
  for (let i = 0; i < out.length; i += 4) {
    const light = lightOf(out, i);
    if (light >= paper) out[i + 3] = 0;
    else if (light > ink) out[i + 3] = Math.round((out[i + 3] * (paper - light)) / FADE);
  }
  return out;
}

/** Alpha below this is as good as nothing. */
const SEEN_ALPHA = 24;

/** The part of a picture that is not see-through; null when nothing is left. */
export function inkBounds(rgba: Uint8ClampedArray, width: number, height: number): { x: number; y: number; width: number; height: number } | null {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (rgba[(y * width + x) * 4 + 3] < SEEN_ALPHA) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}
