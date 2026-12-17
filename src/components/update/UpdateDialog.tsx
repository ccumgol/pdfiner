// "A new version is out": what changed, then download, install and restart.
// Also answers a check the person asked for (up to date, or could not check).
import { useState } from "react";
import { useMessages } from "../../i18n/context";
import { percentDone } from "../../model/update-check";
import { anyUnsaved } from "../../platform/closing";
import { restart } from "../../platform/updates";
import type { UpdateState } from "../../state/useUpdateCheck";
import { useModal } from "../useModal";

type Props = { state: UpdateState; onClose: () => void };
/** `unsaved`: a window has work a restart would lose. */
type Step = { kind: "ask" } | { kind: "unsaved" } | { kind: "installing"; percent: number | null } | { kind: "failed"; message: string };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function UpdateDialog({ state, onClose }: Props) {
  const t = useMessages();
  const open = state.kind === "found" || state.kind === "latest" || state.kind === "failed";
  const ref = useModal(open);
  const [step, setStep] = useState<Step>({ kind: "ask" });
  const busy = step.kind === "installing";

  const install = async () => {
    if (state.kind !== "found") return;
    try {
      if (await anyUnsaved()) return setStep({ kind: "unsaved" });
      setStep({ kind: "installing", percent: null });
      await state.update.install((received, total) => setStep({ kind: "installing", percent: percentDone(received, total) }));
      await restart();
    } catch (err) {
      setStep({ kind: "failed", message: errorText(err) });
    }
  };
  const close = () => {
    if (busy) return;
    setStep({ kind: "ask" });
    onClose();
  };

  return (
    <dialog ref={ref} className="split-dialog update-dialog" onCancel={(e) => { e.preventDefault(); close(); }}>
      {state.kind === "found" && (
        <>
          <h2>{t.updateTitle(state.update.version)}</h2>
          <p className="muted small">{t.updateCurrent(state.update.current)}</p>
          {state.update.notes && <pre className="update-notes">{state.update.notes}</pre>}
          {step.kind === "installing" && <p role="status">{step.percent === null ? t.updateDownloading : t.updateProgress(step.percent)}</p>}
          {step.kind === "unsaved" && <p className="status-error" role="alert">{t.updateUnsaved}</p>}
          {step.kind === "failed" && <p className="status-error" role="alert">{t.updateFailed(step.message)}</p>}
        </>
      )}
      {state.kind === "latest" && <p>{t.updateLatest}</p>}
      {state.kind === "failed" && <p className="status-error" role="alert">{t.updateCheckFailed(state.message)}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={close} disabled={busy}>{state.kind === "found" ? t.updateLater : t.webFontClose}</button>
        {state.kind === "found" && (
          <button type="button" className="primary" onClick={() => void install()} disabled={busy}>{t.updateInstall}</button>
        )}
      </div>
    </dialog>
  );
}
