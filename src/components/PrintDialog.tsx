// Asked before printing a document that has annotations, signatures or
// stamps: which of them to print. Starts with what the screen shows now.
import { useState } from "react";
import { useMessages } from "../i18n/context";
import type { Shown } from "../model/annots-shown";
import { GroupChecks } from "./GroupChecks";
import { useModal } from "./useModal";

type Props = {
  /** The groups the document has. */
  found: Shown;
  /** The groups shown on screen. */
  shown: Shown;
  onCancel: () => void;
  onPrint: (shown: Shown) => void;
};

function PrintForm({ found, shown, onCancel, onPrint }: Props) {
  const t = useMessages();
  const [choice, setChoice] = useState(shown);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onPrint(choice);
      }}
    >
      <h2>{t.printTitle}</h2>
      <p>{t.printWhat}</p>
      <GroupChecks found={found} value={choice} onToggle={(group) => setChoice((c) => ({ ...c, [group]: !c[group] }))} />
      <p className="muted print-note">{t.annotsStay}</p>
      <div className="dialog-actions">
        <button type="button" onClick={onCancel}>{t.cancel}</button>
        <button type="submit" className="primary">{t.print}</button>
      </div>
    </form>
  );
}

export function PrintDialog({ open, ...form }: Props & { open: boolean }) {
  const ref = useModal(open);
  return (
    <dialog ref={ref} className="split-dialog" onCancel={(e) => { e.preventDefault(); form.onCancel(); }}>
      {open && <PrintForm {...form} />}
    </dialog>
  );
}
