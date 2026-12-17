// Saved signatures: drawn strokes (kept as numbers 0..1 inside their box) or
// a picture. They stay on this computer (localStorage) and are placed on a
// page as an ink or picture mark.
import type { CropRect } from "./crop";
import { boundsOf, displayToPage, isSideways, newMarkId, type InkMark, type Point, type Rgb } from "./marks";
import type { Rotation } from "./pages";
import { loadList, storeList } from "./stored-list";

export type DrawnSignature = {
  readonly id: string;
  readonly kind: "ink";
  /** Strokes in 0..1 of the box, whose width/height ratio is `aspect`. */
  readonly strokes: readonly (readonly Point[])[];
  readonly aspect: number;
};
export type PictureSignature = { readonly id: string; readonly kind: "image"; readonly dataUrl: string; readonly aspect: number };
export type Signature = DrawnSignature | PictureSignature;

export const SIGNATURE_COLOR: Rgb = [0.05, 0.1, 0.35];
export const SIGNATURE_WIDTH_PT = 1.6;
export const SIGNATURES_KEY = "pdfiner.signatures";
const MAX_SAVED = 12;

/** Turns strokes drawn in pixels into a signature (box tight around the ink). */
export function signatureFromStrokes(strokes: readonly (readonly Point[])[]): DrawnSignature | null {
  const used = strokes.filter((s) => s.length > 0);
  const box = boundsOf(used.flat());
  if (used.length === 0 || (box.width === 0 && box.height === 0)) return null;
  const w = Math.max(box.width, 1);
  const h = Math.max(box.height, 1);
  return {
    id: newMarkId(),
    kind: "ink",
    strokes: used.map((s) => s.map((p) => ({ x: (p.x - box.x) / w, y: (p.y - box.y) / h }))),
    aspect: w / h,
  };
}

/** A pen mark drawing the signature inside `rect`, upright on a page turned `turn`. */
export function inkMarkFor(sig: DrawnSignature, rect: CropRect, turn: Rotation = 0): InkMark {
  const shown = isSideways(turn) ? { width: rect.height, height: rect.width } : rect;
  const place = (p: Point) => displayToPage({ x: p.x * shown.width, y: p.y * shown.height }, turn, rect);
  return {
    id: newMarkId(),
    kind: "ink",
    strokes: sig.strokes.map((s) => s.map(place)),
    color: SIGNATURE_COLOR,
    width: SIGNATURE_WIDTH_PT,
    signed: true,
  };
}

const isPoint = (p: unknown): boolean => {
  if (typeof p !== "object" || p === null) return false;
  const { x, y } = p as Record<string, unknown>;
  return typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y);
};
const isStrokes = (v: unknown): boolean => Array.isArray(v) && v.every((s) => Array.isArray(s) && s.every(isPoint));

const isSignature = (v: unknown): v is Signature => {
  if (typeof v !== "object" || v === null) return false;
  const s = v as Record<string, unknown>;
  if (typeof s.id !== "string" || typeof s.aspect !== "number" || !(s.aspect > 0)) return false;
  if (s.kind === "image") return typeof s.dataUrl === "string" && s.dataUrl.startsWith("data:image/");
  return s.kind === "ink" && isStrokes(s.strokes);
};

/** Saved signatures; unreadable entries are skipped. */
export const loadSignatures = (storage: Pick<Storage, "getItem">): Signature[] => loadList(storage, SIGNATURES_KEY, isSignature);

/** The list with `sig` first (newest), keeping at most MAX_SAVED. */
export const withSignature = (list: readonly Signature[], sig: Signature): Signature[] => [sig, ...list].slice(0, MAX_SAVED);
export const withoutSignature = (list: readonly Signature[], id: string): Signature[] => list.filter((s) => s.id !== id);

/** Saves the list; false when the browser storage refused (usually full). */
export const storeSignatures = (storage: Pick<Storage, "setItem">, list: readonly Signature[]): boolean =>
  storeList(storage, SIGNATURES_KEY, list);

type Size = { readonly width: number; readonly height: number };
type Box = Size & { readonly left: number; readonly top: number };

/** A point on the screen in the drawing pad's own units, however big the screen shows the pad. */
export function padPoint(client: Point, shown: Box, pad: Size): Point {
  const sx = shown.width > 0 ? pad.width / shown.width : 1;
  const sy = shown.height > 0 ? pad.height / shown.height : 1;
  return { x: (client.x - shown.left) * sx, y: (client.y - shown.top) * sy };
}
