// The chosen picture in the signature and stamp dialogs: a preview on a
// checkered ground, and the switch that removes its background.
import { useRef } from "react";
import { useMessages } from "../../i18n/context";
import type { PictureDraft } from "./usePictureDraft";

export function PictureDraftView({ draft }: { draft: PictureDraft }) {
  const t = useMessages();
  if (!draft.file) return null;
  return (
    <div className="picture-draft">
      <div className="picture-draft-view">{draft.picture && <img src={draft.picture.dataUrl} alt={t.pictureChosen} />}</div>
      <label className="check">
        <input type="checkbox" checked={draft.clear} onChange={(e) => draft.setClear(e.target.checked)} />
        <span>
          {t.pictureClear}
          <small>{t.pictureClearNote}</small>
        </span>
      </label>
      {draft.clear && (
        <label className="picture-strength">
          {t.pictureStrength}
          <input type="range" min={0} max={100} step={5} value={draft.strength} onChange={(e) => draft.setStrength(Number(e.target.value))} />
        </label>
      )}
      {draft.error && <p className="status status-error" role="alert">{draft.error}</p>}
    </div>
  );
}

/** A button that asks for a PNG or JPEG file. */
export function PictureFileButton({ label, onFile }: { label: string; onFile: (file: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" onClick={() => ref.current?.click()}>{label}</button>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </>
  );
}
