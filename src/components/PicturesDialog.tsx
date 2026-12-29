// "Export as Pictures": which pages, PNG or JPEG, and the resolution. The
// form sits in the properties panel; PicturesDialog shows it as a modal where
// there is no panel (split view), like the split form.
import { useState } from "react";
import { useMessages } from "../i18n/context";
import {
  DEFAULT_PICTURE_OPTIONS,
  PICTURE_DPIS,
  type PictureOptions,
  type PictureScope,
} from "../model/picture-export";
import { useModal } from "./useModal";

const SCOPES: readonly PictureScope[] = ["all", "selected", "current"];

type FormProps = {
  /** How many pages each scope covers. */
  counts: Record<PictureScope, number>;
  /** Opened for these pages (the page menu); otherwise all, or the selection when it has several. */
  scope?: PictureScope;
  onCancel: () => void;
  onExport: (options: PictureOptions) => void;
};

export function PicturesForm({ counts, scope, onCancel, onExport }: FormProps) {
  const t = useMessages();
  const [options, setOptions] = useState<PictureOptions>(() =>
    ({ ...DEFAULT_PICTURE_OPTIONS, scope: scope ?? (counts.selected > 1 ? "selected" : DEFAULT_PICTURE_OPTIONS.scope) }),
  );
  const set = (next: Partial<PictureOptions>) => setOptions((o) => ({ ...o, ...next }));
  const count = counts[options.scope];

  return (
    <form
      className="split-form pictures-form"
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
      onSubmit={(e) => {
        e.preventDefault();
        if (count > 0) onExport(options);
      }}
    >
      <h2>{t.picturesTitle}</h2>
      {SCOPES.map((scope) => (
        <label key={scope} className="radio">
          <input type="radio" checked={options.scope === scope} disabled={counts[scope] === 0} onChange={() => set({ scope })} />
          {t.picturesScope[scope]} ({counts[scope]})
        </label>
      ))}
      <label className="field">
        {t.picturesFormat}
        <select value={options.format} onChange={(e) => set({ format: e.target.value === "jpeg" ? "jpeg" : "png" })}>
          <option value="png">{t.picturesPng}</option>
          <option value="jpeg">{t.picturesJpeg}</option>
        </select>
      </label>
      <label className="field">
        {t.picturesDpi}
        <select value={options.dpi} onChange={(e) => set({ dpi: Number(e.target.value) })}>
          {PICTURE_DPIS.map((dpi) => (
            <option key={dpi} value={dpi}>{t.picturesDpiName(dpi)}</option>
          ))}
        </select>
      </label>
      <p className="muted">{t.picturesPreview(count)}</p>
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>{t.cancel}</button>
        <button type="submit" className="primary" disabled={count === 0}>
          {t.picturesChoose}
        </button>
      </div>
    </form>
  );
}

export function PicturesDialog({ open, ...form }: FormProps & { open: boolean }) {
  const ref = useModal(open);
  return (
    <dialog ref={ref} className="split-dialog" onCancel={(e) => { e.preventDefault(); form.onCancel(); }}>
      {open && <PicturesForm key={form.scope} {...form} />}
    </dialog>
  );
}
