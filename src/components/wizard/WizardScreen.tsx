// The scan clean-up wizard: import → straighten → paper & placement →
// check pages → save. Drafts are previewed and approved per step; the
// adjust screen opens on top for fixing a single page by hand.
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import { useWizard, type WizardState } from "../../state/wizard/useWizard";
import type { FinishTool } from "../../state/leave-tool";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";
import { CropScreen } from "../CropScreen";
import { ImportStep, SaveStep } from "./EndSteps";
import { PlaceStep } from "./PlaceStep";
import { ReviewStep } from "./ReviewStep";
import { SkewStep } from "./SkewStep";
import { StepBar } from "./common";

type Props = {
  ws: Workspace;
  views: ViewState;
  onOpen: () => void;
  onSave: () => void;
  onClose: () => void;
  /** Passed to the adjust step's crop screen, so switching modes keeps its straightening. */
  onFinishTool: (finish: FinishTool | undefined) => void;
};

function Nav({ wiz, ws, onClose }: { wiz: WizardState; ws: Workspace; onClose: () => void }) {
  const t = useMessages();
  const busy = !!wiz.measure.progress;
  const empty = ws.pages.length === 0;
  return (
    <div className="wizard-nav">
      <div className="crop-actions">
        <button onClick={() => wiz.go(-1)} disabled={busy || wiz.stepIndex === 0}>{t.wizardBack}</button>
        <button className="primary" onClick={wiz.isLast ? onClose : () => wiz.go(1)} disabled={busy || empty}>
          {wiz.isLast ? t.wizardFinish : t.wizardNext}
        </button>
      </div>
      <button onClick={onClose} disabled={busy}>{t.wizardClose}</button>
    </div>
  );
}

const NON_TEXT_INPUTS = new Set(["range", "checkbox", "radio", "button"]);

/** True when a key goes to a field where Cmd+Z edits the text itself. */
function isTextField(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement) return true;
  return target instanceof HTMLInputElement && !NON_TEXT_INPUTS.has(target.type);
}

/** Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z (or Ctrl+Y): the step's draft first, then the document. */
function useWizardKeys(wiz: WizardState) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextField(e.target) || !(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if ((key === "z" && e.shiftKey) || key === "y") wiz.redo();
      else if (key === "z") wiz.undo();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wiz]);
}

/** Moves on from the import step as soon as pages are opened or scanned. */
function useAdvanceOnImport(wiz: WizardState, pageCount: number) {
  const before = useRef(pageCount);
  useEffect(() => {
    if (wiz.step === "import" && pageCount > before.current) wiz.go(1);
    before.current = pageCount;
  }, [pageCount, wiz]);
}

export function WizardScreen({ ws, views, onOpen, onSave, onClose, onFinishTool }: Props) {
  const wiz = useWizard(ws);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [adjustKey, setAdjustKey] = useState<string | null>(null);
  useAdvanceOnImport(wiz, ws.pages.length);
  useWizardKeys(wiz);

  if (adjustKey) return <CropScreen ws={ws} views={views} startKey={adjustKey} onDone={() => setAdjustKey(null)} onFinishTool={onFinishTool} />;

  const selected = wiz.preview.find((p) => p.key === selectedKey) ?? wiz.preview[0];
  const nav = <Nav wiz={wiz} ws={ws} onClose={onClose} />;
  const common = { wiz, ws, selected, onSelect: setSelectedKey, nav };
  return (
    <main className="wizard">
      <StepBar index={wiz.stepIndex} />
      {wiz.step === "import" && <ImportStep ws={ws} onOpen={onOpen} onContinue={() => wiz.go(1)} nav={nav} />}
      {wiz.step === "skew" && <SkewStep {...common} />}
      {wiz.step === "place" && <PlaceStep {...common} />}
      {wiz.step === "review" && <ReviewStep {...common} selectedKey={selectedKey} onAdjust={setAdjustKey} />}
      {wiz.step === "save" && <SaveStep {...common} onSave={onSave} />}
    </main>
  );
}
