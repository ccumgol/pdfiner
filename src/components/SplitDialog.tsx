// Dialog to split the workspace into several files, by ranges or every N pages.
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../i18n/context";
import { chunkEvery, parseRanges, type RangeGroup } from "../model/ranges";

type Mode = "ranges" | "every";
const DEFAULT_EVERY = 1;

type Props = {
  open: boolean;
  pageCount: number;
  onCancel: () => void;
  onSplit: (groups: RangeGroup[]) => void;
};

export function SplitDialog({ open, pageCount, onCancel, onSplit }: Props) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("ranges");
  const [ranges, setRanges] = useState("");
  const [every, setEvery] = useState(DEFAULT_EVERY);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const parsed = parseRanges(ranges, pageCount);
  const groups: RangeGroup[] =
    mode === "ranges" ? (parsed.ok ? parsed.groups : []) : chunkEvery(pageCount, every);
  const error = mode === "ranges" && !parsed.ok && ranges.trim() !== "" ? t.rangeError(parsed.error, parsed.part) : null;

  return (
    <dialog ref={ref} className="split-dialog" onCancel={onCancel} onClose={onCancel}>
      <form
        method="dialog"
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
    </dialog>
  );
}
