// The stamp library: saved pictures (signature scans, logos) to put on the
// page, with adding, renaming and removing. Kept only on this computer.
import { useState } from "react";
import { useMessages } from "../../i18n/context";
import { newStamp, renamed, stampName, withoutStamp, withStamp, type Stamp } from "../../model/stamps";
import { stampList, useSavedList } from "../../state/saved-lists";
import { useModal } from "../useModal";
import { PictureDraftView, PictureFileButton } from "./PictureDraftView";
import { usePictureDraft } from "./usePictureDraft";

type Props = { open: boolean; onClose: () => void; onPick: (stamp: Stamp) => void };

function StampRow({ stamp, onUse, onRename, onRemove }: {
  stamp: Stamp;
  onUse: () => void;
  onRename: (name: string) => void;
  onRemove: () => void;
}) {
  const t = useMessages();
  const [name, setName] = useState(stamp.name);
  return (
    <li>
      <img src={stamp.dataUrl} alt="" className="stamp-preview" />
      <input
        aria-label={t.stampName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => onRename(name)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <button type="button" onClick={onUse}>{t.stampUse}</button>
      <button type="button" onClick={onRemove}>{t.stampRemove}</button>
    </li>
  );
}

export function StampDialog({ open, onClose, onPick }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  const stamps = useSavedList(stampList);
  const [notSaved, setNotSaved] = useState(false);
  const draft = usePictureDraft(t.pictureError);

  const update = (list: Stamp[]) => setNotSaved(!stampList.set(list));
  const close = () => {
    draft.choose(null);
    onClose();
  };
  /** Keeps the chosen picture as a stamp; also puts it on the page when `use` is set. */
  const keep = (use: boolean) => {
    if (!draft.file || !draft.picture) return;
    const stamp = newStamp(stampName(draft.file.name), draft.picture.dataUrl, draft.picture.aspect);
    update(withStamp(stamps, stamp));
    draft.choose(null);
    if (use) onPick(stamp);
  };

  return (
    <dialog ref={ref} className="split-dialog sig-dialog stamp-dialog" onCancel={close} onClose={close}>
      <h2>{t.stampTitle}</h2>
      <p className="muted">{t.stampIntro}</p>
      {stamps.length === 0 && !draft.file && <p className="muted">{t.stampNone}</p>}
      <ul className="sig-list stamp-list">
        {stamps.map((s) => (
          <StampRow
            key={s.id}
            stamp={s}
            onUse={() => { draft.choose(null); onPick(s); }}
            onRename={(name) => name !== s.name && update(renamed(stamps, s.id, name))}
            onRemove={() => update(withoutStamp(stamps, s.id))}
          />
        ))}
      </ul>
      {draft.file && <h3>{t.stampFromPicture}</h3>}
      <PictureDraftView draft={draft} />
      <p className="muted small">{t.stampLocal}</p>
      {notSaved && <p className="status status-error" role="alert">{t.stampNotSaved}</p>}
      <div className="dialog-actions">
        <PictureFileButton label={draft.file ? t.pictureOther : t.stampAdd} onFile={draft.choose} />
        <span className="spacer" />
        <button type="button" onClick={close}>{t.stampClose}</button>
        {draft.file && <button type="button" disabled={!draft.picture} onClick={() => keep(false)}>{t.stampKeep}</button>}
        {draft.file && <button type="button" className="primary" disabled={!draft.picture} onClick={() => keep(true)}>{t.signatureSave}</button>}
      </div>
    </dialog>
  );
}
