// Asked when a window with unsaved changes is about to close.
import { useEffect, useRef } from "react";
import { useMessages } from "../i18n/context";
import type { CloseQuestion } from "../state/useCloseGuard";
import { useModal } from "./useModal";

export function UnsavedDialog({ question }: { question: CloseQuestion | null }) {
  const t = useMessages();
  const ref = useModal(question !== null);
  // A dialog first focuses its first button, here the one that loses the work: Return must save instead.
  const save = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (question) save.current?.focus();
  }, [question]);
  return (
    <dialog ref={ref} className="split-dialog" onCancel={(e) => { e.preventDefault(); question?.answer("cancel"); }}>
      {question && (
        <>
          <h2>{t.unsavedTitle(question.name)}</h2>
          <p>{t.unsavedNote}</p>
          <div className="dialog-actions">
            <button type="button" onClick={() => question.answer("discard")}>{t.unsavedDiscard}</button>
            <span className="spacer" />
            <button type="button" onClick={() => question.answer("cancel")}>{t.cancel}</button>
            <button type="button" ref={save} className="primary" onClick={() => question.answer("save")}>{t.unsavedSave}</button>
          </div>
        </>
      )}
    </dialog>
  );
}
