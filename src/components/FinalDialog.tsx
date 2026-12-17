// Asked before saving a copy to send out: explains that signatures become
// part of the page, and whether ordinary annotations go in (normally not).
import { useState } from "react";
import { useMessages } from "../i18n/context";
import { useModal } from "./useModal";

type Props = {
  /** The document has ordinary annotations to leave out. */
  hasAnnots: boolean;
  /** What its text boxes that are ordinary annotations say. */
  looseTexts: readonly string[];
  onCancel: () => void;
  onSave: (annots: boolean) => void;
};

/** More text boxes than this are only counted. */
const MAX_LISTED = 4;

function FinalForm({ hasAnnots, looseTexts, onCancel, onSave }: Props) {
  const t = useMessages();
  const [annots, setAnnots] = useState(false);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(annots);
      }}
    >
      <h2>{t.finalTitle}</h2>
      <p className="print-note">{t.finalNote}</p>
      {hasAnnots && (
        <label className="check">
          <input type="checkbox" checked={annots} onChange={(e) => setAnnots(e.target.checked)} />
          <span>{t.finalAnnots}<small>{t.finalAnnotsNote}</small></span>
        </label>
      )}
      {!annots && looseTexts.length > 0 && (
        <div className="final-loose" role="note">
          {t.finalLoose(looseTexts.length)}
          <ul>
            {looseTexts.slice(0, MAX_LISTED).map((text, i) => <li key={i}>{text}</li>)}
            {looseTexts.length > MAX_LISTED && <li>…</li>}
          </ul>
          {t.finalLooseHelp}
        </div>
      )}
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>{t.cancel}</button>
        <button type="submit" className="primary">{t.finalButton}</button>
      </div>
    </form>
  );
}

export function FinalDialog({ open, ...form }: Props & { open: boolean }) {
  const ref = useModal(open);
  return (
    <dialog ref={ref} className="split-dialog" onCancel={(e) => { e.preventDefault(); form.onCancel(); }}>
      {open && <FinalForm {...form} />}
    </dialog>
  );
}
