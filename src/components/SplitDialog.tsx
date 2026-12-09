// Splitting the workspace into several files, by ranges or every N pages.
// SplitForm sits in the properties panel (M11-4); SplitDialog shows the
// same form as a modal where there is no panel (split view).
import { useState } from "react";
import { useMessages } from "../i18n/context";
import { chunkEvery, parseRanges, type RangeGroup } from "../model/ranges";
import { useModal } from "./useModal";

type Mode = "ranges" | "every";
const DEFAULT_EVERY = 1;

type FormProps = {
  pageCount: number;
  onCancel: () => void;
  onSplit: (groups: RangeGroup[]) => void;
};

export function SplitForm({ pageCount, onCancel, onSplit }: FormProps) {
  const t = useMessages();
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState("");
  const [every, setEvery] = useState(DEFAULT_EVERY);

  const parsed = parseRanges(ranges, pageCount);
  const groups: RangeGroup[] =
    mode === "ranges" ? (parsed.ok ? parsed.groups : []) : chunkEvery(pageCount, every);
  const error = mode === "ranges" && !parsed.ok && ranges.trim() !== "" ? t.rangeError(parsed.error, parsed.part) : null;

  return (
    <form
      className="split-form"
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      onSubmit={(e) => {
        e.preventDefault();
        if (groups.length > 0) onSplit(groups);
      }}
    >
      <h2>{t.splitTitle}</h2>
      <label className="radio">
        <input type="radio" checked={mode === "ranges"} onChange={() => setMode("ranges")} />
        {t.splitByRanges}
      </label>
      {mode === "ranges" && (
        <div className="field">
          <input
            autoFocus
            value={ranges}
            onChange={(e) => setRanges(e.target.value)}
            placeholder="1-3, 5, 8-"
            aria-describedby="ranges-hint"
          />
          <small id="ranges-hint">{t.rangesHint}</small>
        </div>
      )}
      <label className="radio">
        <input type="radio" checked={mode === "every"} onChange={() => setMode("every")} />
        {t.splitEvery}
      </label>
      {mode === "every" && (
        <div className="field">
          <input
            type="number"
            min={1}
            max={pageCount}
            value={every}
            onChange={(e) => setEvery(Math.max(1, Math.floor(Number(e.target.value)) || DEFAULT_EVERY))}
            aria-label={t.everyHint}
          />
          <small>{t.everyHint}</small>
        </div>
      )}
      <p className={error ? "status-error" : "muted"}>{error ?? t.splitPreview(groups.length)}</p>
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>{t.cancel}</button>
        <button type="submit" className="primary" disabled={groups.length === 0}>
          {t.chooseFolder}
        </button>
      </div>
    </form>
  );
}

export function SplitDialog({ open, ...form }: FormProps & { open: boolean }) {
  const ref = useModal(open);
  return (
    <dialog ref={ref} className="split-dialog" onCancel={(e) => { e.preventDefault(); form.onCancel(); }}>
      {open && <SplitForm {...form} />}
    </dialog>
  );
}
