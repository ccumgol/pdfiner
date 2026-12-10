// The font size of text marks: typed freely (points, halves allowed) or
// picked from the usual sizes. A typed size applies on Enter or when the
// box is left, so typing "14" makes one undo step, not two.
import { ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { useMessages } from "../../i18n/context";

export const FONT_SIZES: readonly number[] = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64, 72];
export const MIN_FONT_PT = 1;
export const MAX_FONT_PT = 400;
const STEP_PT = 0.5;

/** The typed size, rounded to half points, or null when it is not a usable size. */
export function parseFontSize(text: string): number | null {
  const n = Number(text.trim().replace(",", "."));
  if (!Number.isFinite(n) || n < MIN_FONT_PT || n > MAX_FONT_PT) return null;
  return Math.round(n / STEP_PT) * STEP_PT;
}

type Props = { value: number; onChange: (size: number) => void };

export function FontSizeField({ value, onChange }: Props) {
  const t = useMessages();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const size = parseFontSize(draft);
    if (size === null) return setDraft(String(value));
    setDraft(String(size));
    if (size !== value) onChange(size);
  };

  return (
    <span className="annotate-field font-size-field">
      <label htmlFor="mark-font-size">{t.markFontSize}</label>
      <input
        id="mark-font-size"
        type="number"
        inputMode="decimal"
        min={MIN_FONT_PT}
        max={MAX_FONT_PT}
        step={STEP_PT}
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
      <span className="font-size-presets" data-tip={t.markFontSizes}>
        <ChevronDown size={14} aria-hidden />
        <select
          aria-label={t.markFontSizes}
          value=""
          onChange={(e) => e.target.value && onChange(Number(e.target.value))}
        >
          <option value="" disabled>{t.markFontSizes}</option>
          {FONT_SIZES.map((s) => <option key={s} value={s}>{s} pt</option>)}
        </select>
      </span>
    </span>
  );
}
