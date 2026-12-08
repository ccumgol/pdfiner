// Tools and style controls of the annotate screen.
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import type { MarkTool } from "../../i18n/marks-messages";
import { colorGroup } from "../../model/mark-draft";
import { hexToRgb, rgbToHex } from "../../model/marks";
import type { AnnotateState } from "../../state/useAnnotate";

const TOOLS: readonly MarkTool[] = [
  "form",
  "select", "text", "image", "signature", "stamp", "signhere", "whiteout", "erase", "highlight", "rect", "ellipse", "line", "arrow", "ink", "note",
];
const WIDTHS = [1, 2, 3, 5, 8];
const ERASER_WIDTHS = [4, 8, 12, 20, 32, 48];
const FONT_SIZES = [8, 10, 12, 14, 18, 24, 32, 48];

/**
 * A colour input that applies its colour once, when the picker closes
 * (the native "change" event), so dragging across the palette makes one
 * undo step instead of dozens.
 */
function ColorField({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(value);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => setShown(value), [value]);
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const onChange = () => pick.current(input.value);
    input.addEventListener("change", onChange);
    return () => input.removeEventListener("change", onChange);
  }, []);
  return <input ref={ref} type="color" value={shown} onChange={(e) => setShown(e.target.value)} />;
}

type Props = {
  st: AnnotateState;
  /** Picture, signature and stamp tools open a chooser instead of drawing. */
  onPicture: () => void;
  onSignature: () => void;
  onStamp: () => void;
  /** The page's document has form fields (shows the form tool). */
  hasForm: boolean;
};

export function AnnotateBar({ st, onPicture, onSignature, onStamp, hasForm }: Props) {
  const t = useMessages();
  const pick = (tool: MarkTool) => {
    if (tool === "image") onPicture();
    else if (tool === "signature") onSignature();
    else if (tool === "stamp") onStamp();
    else st.setTool(tool);
  };
  const kind = st.selected?.kind;
  const usesColor = colorGroup(st.tool) !== null || (kind !== undefined && colorGroup(kind) !== null);
  const usesText = st.tool === "text" || kind === "text";
  const usesWidth = ["rect", "ellipse", "line", "arrow", "ink"].some((k) => st.tool === k || kind === k);
  const usesEraser = st.tool === "erase" || kind === "erase";
  const usesFill = ["rect", "ellipse"].some((k) => st.tool === k || kind === k);

  return (
    <div className="annotate-bar" role="toolbar">
      {TOOLS.filter((tool) => tool !== "form" || hasForm).map((tool) => (
        <button key={tool} className={st.tool === tool ? "active" : ""} aria-pressed={st.tool === tool} onClick={() => pick(tool)}>
          {t.markTools[tool]}
        </button>
      ))}
      <span className="sep" />
      {usesColor && (
        <label className="annotate-field">
          {t.markColor}
          <ColorField value={rgbToHex(st.style.color)} onPick={(hex) => st.setStyle({ color: hexToRgb(hex) })} />
        </label>
      )}
      {usesWidth && (
        <label className="annotate-field">
          {t.markWidth}
          <select value={st.style.width} onChange={(e) => st.setStyle({ width: Number(e.target.value) })}>
            {WIDTHS.map((w) => <option key={w} value={w}>{w} pt</option>)}
          </select>
        </label>
      )}
      {usesEraser && (
        <label className="annotate-field">
          {t.markEraserWidth}
          <select value={st.style.eraserWidth} onChange={(e) => st.setStyle({ eraserWidth: Number(e.target.value) })}>
            {ERASER_WIDTHS.map((w) => <option key={w} value={w}>{w} pt</option>)}
          </select>
        </label>
      )}
      {usesFill && (
        <label className="annotate-field">
          <input type="checkbox" checked={st.style.fill} onChange={(e) => st.setStyle({ fill: e.target.checked })} />
          {t.markFill}
        </label>
      )}
      {usesText && (
        <label className="annotate-field">
          {t.markFontSize}
          <select value={st.style.fontSize} onChange={(e) => st.setStyle({ fontSize: Number(e.target.value) })}>
            {FONT_SIZES.map((s) => <option key={s} value={s}>{s} pt</option>)}
          </select>
        </label>
      )}
      {st.selected && <button onClick={st.removeSelected}>{t.markDelete}</button>}
    </div>
  );
}
