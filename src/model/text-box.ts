// How a text box lays out its text: background, inner margin and where the
// text sits (left/centre/right, top/middle/bottom). Boxes made before these
// options existed have none of the fields and keep the old look.
import type { CropRect } from "./crop";
import type { Rgb, TextMark } from "./marks";

export type TextAlign = "left" | "center" | "right";
export type TextVAlign = "top" | "middle" | "bottom";

export type TextBoxLook = {
  /** Background colour; null leaves the box clear. */
  readonly fill: Rgb | null;
  /** Inner margin on every side, in points. */
  readonly padding: number;
  readonly align: TextAlign;
  readonly valign: TextVAlign;
};

export const DEFAULT_TEXT_BOX: TextBoxLook = { fill: null, padding: 0, align: "left", valign: "top" };
export const TEXT_ALIGNS: readonly TextAlign[] = ["left", "center", "right"];
export const TEXT_VALIGNS: readonly TextVAlign[] = ["top", "middle", "bottom"];
export const MAX_PADDING_PT = 72;

/** The box's look, with defaults for what it does not say. */
export function textBoxLook(m: Pick<TextMark, "fill" | "padding" | "align" | "valign">): TextBoxLook {
  return {
    fill: m.fill ?? null,
    padding: m.padding ?? 0,
    align: m.align ?? "left",
    valign: m.valign ?? "top",
  };
}

/** The mark with `look` (fields left at their default are left out). */
export function withTextBoxLook(m: TextMark, look: TextBoxLook): TextMark {
  const { fill: _f, padding: _p, align: _a, valign: _v, ...rest } = m;
  return {
    ...rest,
    ...(look.fill ? { fill: look.fill } : {}),
    ...(look.padding > 0 ? { padding: look.padding } : {}),
    ...(look.align !== "left" ? { align: look.align } : {}),
    ...(look.valign !== "top" ? { valign: look.valign } : {}),
  };
}

/** A typed margin clamped to what a box can use (0 to MAX_PADDING_PT, half points). */
export function clampPadding(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(Math.min(Math.max(n, 0), MAX_PADDING_PT) * 2) / 2;
}

/** The box less its margin on every side (never narrower than nothing). */
export function innerBox(r: CropRect, padding: number): CropRect {
  const p = Math.min(padding, r.width / 2, r.height / 2);
  return { x: r.x + p, y: r.y + p, width: r.width - 2 * p, height: r.height - 2 * p };
}

/** How far down the text starts in a box `room` tall holding `textHeight` of text. */
export function vOffset(valign: TextVAlign, room: number, textHeight: number): number {
  const spare = Math.max(0, room - textHeight);
  if (valign === "middle") return spare / 2;
  return valign === "bottom" ? spare : 0;
}
