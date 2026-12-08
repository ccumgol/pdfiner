// The stamp library: saved pictures (signature scans, logos) to put on the
// page, with adding, renaming and removing. Kept only on this computer.
import { useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import { loadStamps, newStamp, renamed, stampName, storeStamps, withoutStamp, withStamp, type Stamp } from "../../model/stamps";
import { useModal } from "../useModal";
import { stampPicture } from "./stamp-picture";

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
  const fileRef = useRef<HTMLInputElement>(null);
  const [stamps, setStamps] = useState<Stamp[]>(() => loadStamps(localStorage));
  const [seeThrough, setSeeThrough] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const update = (list: Stamp[]) => {
    setStamps(list);
    setProblem(storeStamps(localStorage, list) ? null : t.stampNotSaved);
  };

  const add = async (file: File | undefined) => {
    if (!file) return;
    try {
      const pic = await stampPicture(file, seeThrough);
      update(withStamp(stamps, newStamp(stampName(file.name), pic.dataUrl, pic.aspect)));
    } catch (e) {
      setProblem(t.pictureError(e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <dialog ref={ref} className="split-dialog sig-dialog stamp-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{t.stampTitle}</h2>
      <p className="muted">{t.stampIntro}</p>
      {stamps.length === 0 && <p className="muted">{t.stampNone}</p>}
      <ul className="sig-list stamp-list">
        {stamps.map((s) => (
          <StampRow
            key={s.id}
            stamp={s}
            onUse={() => onPick(s)}
            onRename={(name) => name !== s.name && update(renamed(stamps, s.id, name))}
            onRemove={() => update(withoutStamp(stamps, s.id))}
          />
        ))}
      </ul>
      <label className="radio">
        <input type="checkbox" checked={seeThrough} onChange={(e) => setSeeThrough(e.target.checked)} />
        {t.stampSeeThrough}
      </label>
      <p className="muted small">{t.stampSeeThroughHint} {t.stampLocal}</p>
      {problem && <p className="status status-error" role="alert">{problem}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={() => fileRef.current?.click()}>{t.stampAdd}</button>
        <span className="spacer" />
        <button type="button" onClick={onClose}>{t.stampClose}</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          void add(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </dialog>
  );
}
