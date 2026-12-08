// Dragging the crop frame on the crop screen: moving it, or pulling one of its
// eight handles. Works in display-space points; pure for testing.
import { clampRect, MIN_CROP_PT, type CropRect, type Size } from "./crop";

export type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const RESIZE_HANDLES: readonly Exclude<Handle, "move">[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** Moves one edge, keeping it on the page and at least MIN_CROP_PT from the opposite edge. */
function moveLow(edge: number, delta: number, high: number): number {
  return clamp(edge + delta, 0, high - MIN_CROP_PT);
}

function moveHigh(edge: number, delta: number, low: number, limit: number): number {
  return clamp(edge + delta, low + MIN_CROP_PT, limit);
}

/** The frame after dragging `handle` by (dx, dy) points from `start`. */
export function dragRect(start: CropRect, handle: Handle, dx: number, dy: number, page: Size): CropRect {
  if (handle === "move") return clampRect({ ...start, x: start.x + dx, y: start.y + dy }, page);
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;
  if (handle.includes("w")) left = moveLow(left, dx, right);
  if (handle.includes("e")) right = moveHigh(right, dx, left, page.width);
  if (handle.includes("n")) top = moveLow(top, dy, bottom);
  if (handle.includes("s")) bottom = moveHigh(bottom, dy, top, page.height);
  return { x: left, y: top, width: right - left, height: bottom - top };
}
