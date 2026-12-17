// Text box options in the annotate bar: background, inner margin and where
// the text sits, and whether it is part of the page. They apply to the selected box, else to the next new one.
import {
  AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  TextAlignCenter, TextAlignEnd, TextAlignStart, type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useMessages } from "../../i18n/context";
import { hexToRgb, rgbToHex, type Rgb } from "../../model/marks";
import { clampPadding, MAX_PADDING_PT, textBoxLook, type TextAlign, type TextBoxLook, type TextVAlign } from "../../model/text-box";
import type { AnnotateState } from "../../state/useAnnotate";
import { IconButton } from "../ui/IconButton";
import { ColorField } from "./ColorField";

/** Background a box gets when one is first turned on: a soft yellow. */
const FIRST_FILL: Rgb = [1, 0.96, 0.7];
const ALIGN_ICONS: Readonly<Record<TextAlign, LucideIcon>> = { left: TextAlignStart, center: TextAlignCenter, right: TextAlignEnd };
const VALIGN_ICONS: Readonly<Record<TextVAlign, LucideIcon>> = {
  top: AlignVerticalJustifyStart, middle: AlignVerticalJustifyCenter, bottom: AlignVerticalJustifyEnd,
};

/** The selected box's look, else the look new boxes get. */
function shownLook(st: AnnotateState): TextBoxLook {
  const m = st.selected;
  return m?.kind === "text" ? textBoxLook(m) : st.style.textBox;
}

/** The inner margin, applied on Enter or when the box is left (one undo step). */
function PaddingField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const t = useMessages();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  const commit = () => {
    const n = clampPadding(Number(draft.replace(",", ".")));
    setDraft(String(n));
    if (n !== value) onChange(n);
  };
  return (
    <label className="annotate-field padding-field">
      {t.markPadding}
      <input
        type="number"
        min={0}
        max={MAX_PADDING_PT}
        step={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(String(value));
        }}
      />
      <span className="font-size-unit">pt</span>
    </label>
  );
}

export function TextBoxOptions({ st }: { st: AnnotateState }) {
  const t = useMessages();
  const look = shownLook(st);
  const set = (change: Partial<TextBoxLook>) => st.setStyle({ textBox: { ...look, ...change } });
  const filled = st.selected?.kind === "text" ? st.selected.filled === true : st.style.filled;
  return (
    <>
      <label className="annotate-field" data-tip={t.markFilledHint}>
        <input type="checkbox" checked={filled} onChange={(e) => st.setStyle({ filled: e.target.checked })} />
        {t.markFilled}
      </label>
      <label className="annotate-field">
        <input type="checkbox" checked={look.fill !== null} onChange={(e) => set({ fill: e.target.checked ? FIRST_FILL : null })} />
        {t.markBackground}
      </label>
      {look.fill && <ColorField value={rgbToHex(look.fill)} onPick={(hex) => set({ fill: hexToRgb(hex) })} />}
      <PaddingField value={look.padding} onChange={(padding) => set({ padding })} />
      <span className="segmented" role="group" aria-label={t.markAlignLabel}>
        {(["left", "center", "right"] as const).map((a) => (
          <IconButton key={a} icon={ALIGN_ICONS[a]} label={t.markAlign[a]} pressed={look.align === a} onClick={() => set({ align: a })} />
        ))}
      </span>
      <span className="segmented" role="group" aria-label={t.markVAlignLabel}>
        {(["top", "middle", "bottom"] as const).map((v) => (
          <IconButton key={v} icon={VALIGN_ICONS[v]} label={t.markVAlign[v]} pressed={look.valign === v} onClick={() => set({ valign: v })} />
        ))}
      </span>
    </>
  );
}
