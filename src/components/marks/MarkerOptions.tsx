// The freehand highlighter's thickness and its usual colours (any other
// colour comes from the colour field beside them).
import { useMessages } from "../../i18n/context";
import { rgbToHex, type Rgb } from "../../model/marks";
import { HIGHLIGHT_COLOR } from "../../model/mark-draft";
import { penLook } from "../../model/shapes";
import type { AnnotateState } from "../../state/useAnnotate";

const WIDTHS = [3, 6, 9, 12, 15, 18, 24, 36];
const COLORS = [
  ["yellow", HIGHLIGHT_COLOR],
  ["green", [0.45, 0.95, 0.3]],
  ["blue", [0.3, 0.8, 1]],
  ["pink", [1, 0.4, 0.7]],
  ["orange", [1, 0.6, 0.15]],
] as const satisfies readonly (readonly [string, Rgb])[];

export function MarkerOptions({ st }: { st: AnnotateState }) {
  const t = useMessages();
  const m = st.selected?.kind === "ink" && st.selected.pen === "marker" ? st.selected : null;
  const width = m ? Math.round(penLook("marker", m.width).width) : st.style.markerWidth;
  const color = rgbToHex(m?.color ?? st.style.color);
  // A stroke resized by its corner can have any width.
  const widths = WIDTHS.includes(width) ? WIDTHS : [...WIDTHS, width].sort((a, b) => a - b);
  return (
    <>
      <span className="marker-colors" role="group" aria-label={t.markColor}>
        {COLORS.map(([name, rgb]) => (
          <button
            key={name}
            type="button"
            className="marker-color"
            style={{ background: rgbToHex(rgb) }}
            aria-label={t.markerColors[name]}
            aria-pressed={rgbToHex(rgb) === color}
            data-tip={t.markerColors[name]}
            onClick={() => st.setStyle({ color: rgb })}
          />
        ))}
      </span>
      <label className="annotate-field">
        {t.markerWidth}
        <select value={width} onChange={(e) => st.setStyle({ markerWidth: Number(e.target.value) })}>
          {widths.map((w) => <option key={w} value={w}>{w} pt</option>)}
        </select>
      </label>
    </>
  );
}
