// The size of the page thumbnails and how many fit side by side. The pages
// run left to right, then down (like the letter Z).

/** Widths in CSS pixels that "larger" and "smaller" step through. */
export const THUMB_STEPS: readonly number[] = [48, 64, 80, 100, 124, 152, 200, 260, 340, 430];
const THUMB_MIN = THUMB_STEPS[0];
const THUMB_MAX = THUMB_STEPS[THUMB_STEPS.length - 1];

/** Room a thumbnail takes on top of its width: the frame shown when it is selected. */
const FRAME_PX = 12;

export const clampThumb = (px: number) => Math.round(Math.max(THUMB_MIN, Math.min(px, THUMB_MAX)));

/** The next width in `direction` (1 larger, -1 smaller), staying within the steps. */
export function stepThumb(px: number, direction: 1 | -1): number {
  const next = direction > 0 ? THUMB_STEPS.find((s) => s > px) : [...THUMB_STEPS].reverse().find((s) => s < px);
  return next ?? (direction > 0 ? THUMB_MAX : THUMB_MIN);
}

/** True when a step in `direction` changes the size. */
export const canStepThumb = (px: number, direction: 1 | -1) => (direction > 0 ? px < THUMB_MAX : px > THUMB_MIN);

/** How many thumbnails of `thumbPx` fit side by side in `width`, `gap` apart (at least one). */
export const columnsIn = (width: number, thumbPx: number, gap: number) =>
  Math.max(1, Math.floor((width + gap) / (thumbPx + FRAME_PX + gap)));
