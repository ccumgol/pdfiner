// Stacking order of marks: later marks are drawn over earlier ones, on
// screen and as annotations in the saved file. Marks painted into the page
// (content eraser, paper colour, mosaic, rewritten text) always end up under
// the annotations when saved, whatever their place here.
import type { Mark } from "./marks";

export type Restack = "front" | "forward" | "backward" | "back";

function target(count: number, from: number, how: Restack): number {
  if (how === "front") return count - 1;
  if (how === "back") return 0;
  return Math.min(count - 1, Math.max(0, from + (how === "forward" ? 1 : -1)));
}

/** True when mark `id` can move that way (it is not already there). */
export function canRestack(marks: readonly Mark[], id: string, how: Restack): boolean {
  const from = marks.findIndex((m) => m.id === id);
  return from >= 0 && target(marks.length, from, how) !== from;
}

/** Moves mark `id` to the front or back, or one place up or down. */
export const restackMark = (id: string, how: Restack) => (marks: readonly Mark[]): Mark[] => {
  const from = marks.findIndex((m) => m.id === id);
  if (from < 0) return [...marks];
  const to = target(marks.length, from, how);
  const rest = marks.filter((_, k) => k !== from);
  return [...rest.slice(0, to), marks[from], ...rest.slice(to)];
};
