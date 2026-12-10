// Tools and style controls of the annotate screen.
import { BringToFront, ChevronDown, ChevronUp, SendToBack, Trash2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import type { MarkTool } from "../../i18n/marks-messages";
import { colorGroup } from "../../model/mark-draft";
import { canRestack, type Restack } from "../../model/mark-order";
import { hexToRgb, rgbToHex } from "../../model/marks";
import { IconButton } from "../ui/IconButton";
import { InTopBar } from "../ui/top-bar";
import { ExtraOptions } from "./ExtraOptions";
import { FontSizeField } from "./FontSizeField";
import { TOOL_ICONS } from "./tool-icons";
import type { AnnotateState } from "../../state/useAnnotate";

/** Tools in groups: pick and type, add things, hide things, draw, point out. */
const TOOL_GROUPS: readonly (readonly MarkTool[])[] = [
  ["form", "select", "edittext", "text", "callout", "note"],
  ["image", "signature", "stamp", "signhere"],
  ["whiteout", "paper", "erase", "mosaic"],
  ["highlight", "ink", "rect", "roundrect", "ellipse", "line", "arrow", "bigarrow", "elbow"],
  ["badge", "spotlight", "magnifier"],
];
const WIDTH_KINDS = ["rect", "roundrect", "ellipse", "line", "arrow", "bigarrow", "elbow", "ink", "magnifier"];
const TEXT_SIZE_KINDS = ["text", "callout", "badge"];
const WIDTHS = [1, 2, 3, 5, 8];
const ERASER_WIDTHS = [4, 8, 12, 20, 32, 48];

const RESTACKS: readonly (readonly [Restack, LucideIcon])[] = [
  ["front", BringToFront],
  ["forward", ChevronUp],
  ["backward", ChevronDown],
  ["back", SendToBack],
];

/** Moves the selected mark over or under the others. */
function RestackButtons({ st, id }: { st: AnnotateState; id: string }) {
  const t = useMessages();
  return (
    <span className="segmented" role="group" aria-label={t.markRestackLabel}>
      {RESTACKS.map(([how, icon]) => (
        <IconButton key={how} icon={icon} label={t.markRestack[how]} onClick={() => st.restackSelected(how)} disabled={!canRestack(st.marks, id, how)} />
      ))}
    </span>
  );
}

/** The selected text's own size, else the size new text gets. */
function shownFontSize(st: AnnotateState): number {
  const m = st.selected;
  return m && (m.kind === "text" || m.kind === "callout") ? m.size : st.style.fontSize;
}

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
  const uses = (kinds: readonly string[]) => kinds.some((k) => st.tool === k || kind === k);
  const usesText = uses(TEXT_SIZE_KINDS);
  const usesWidth = uses(WIDTH_KINDS);
  const usesEraser = uses(["erase"]);
  const usesFill = uses(["rect", "roundrect", "ellipse"]);

  return (
    <InTopBar>
    <div className="annotate-bar" role="toolbar">
      {TOOL_GROUPS.map((group, g) => (
        <span key={g} className="tool-group">
          {group.filter((tool) => tool !== "form" || hasForm).map((tool) => (
            <IconButton key={tool} icon={TOOL_ICONS[tool]} label={t.markTools[tool]} pressed={st.tool === tool} onClick={() => pick(tool)} />
          ))}
        </span>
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
      {usesText && <FontSizeField value={shownFontSize(st)} onChange={(fontSize) => st.setStyle({ fontSize })} />}
      <ExtraOptions st={st} />
      {st.selected && <RestackButtons st={st} id={st.selected.id} />}
      {st.selected && <IconButton icon={Trash2} label={t.markDelete} showLabel onClick={st.removeSelected} />}
    </div>
    </InTopBar>
  );
}
