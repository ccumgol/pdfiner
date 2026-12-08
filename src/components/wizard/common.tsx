// Pieces shared by the wizard steps: the step bar, the layout (page strip,
// stage, panel), run/stop controls for page-by-page detection and the
// approve / undo-this-step controls.
import { useRef, type ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import type { Size } from "../../model/crop";
import { WIZARD_STEPS } from "../../model/wizard";
import type { Measure } from "../../state/wizard/useMeasure";
import { useElementSize } from "../useElementSize";

/** Room kept around pages on the stage (rotation handles sit outside the corners). */
const STAGE_PADDING_PX = 72;

export function StepBar({ index }: { index: number }) {
  const t = useMessages();
  return (
    <ol className="wizard-steps">
      {WIZARD_STEPS.map((s, i) => (
        <li key={s} className={i === index ? "current" : i < index ? "past" : ""}>
          <span className="wizard-step-no">{i + 1}</span>
          {t.wizardSteps[s]}
        </li>
      ))}
    </ol>
  );
}

type LayoutProps = {
  strip?: ReactNode;
  /** Draws the stage into a box of the given size (CSS pixels, padding taken off). */
  stage: (box: Size) => ReactNode;
  panel: ReactNode;
  nav: ReactNode;
  title: string;
};

export function WizardLayout({ strip, stage, panel, nav, title }: LayoutProps) {
  const ref = useRef<HTMLDivElement>(null);
  const size = useElementSize(ref);
  const box = { width: Math.max(0, size.width - STAGE_PADDING_PX), height: Math.max(0, size.height - STAGE_PADDING_PX) };
  return (
    <div className="wizard-body">
      {strip}
      <div ref={ref} className="wizard-stage">{box.width > 0 && stage(box)}</div>
      <aside className="crop-panel wizard-panel">
        <h3 className="crop-heading">{title}</h3>
        {panel}
        {nav}
      </aside>
    </div>
  );
}

/** Run button, or progress with a stop button while a run is going. */
export function RunButton({ measure, label, onRun, disabled }: {
  measure: Measure;
  label: string;
  onRun: () => void;
  disabled?: boolean;
}) {
  const t = useMessages();
  if (measure.progress) {
    return (
      <div className="wizard-progress">
        <progress value={measure.progress.n} max={measure.progress.total} />
        <span className="muted">{t.wizardProgress(measure.progress.n, measure.progress.total)}</span>
        <button onClick={measure.stop}>{t.wizardCancel}</button>
      </div>
    );
  }
  return (
    <>
      <button onClick={onRun} disabled={disabled}>{label}</button>
      {measure.failed && <p className="status-error crop-notice">{t.errorRender}</p>}
    </>
  );
}

/** Approve a draft, or undo the approved step. */
export function Approval({ hasDraft, approved, onApprove, onRevert }: {
  hasDraft: boolean;
  approved: boolean;
  onApprove: () => void;
  onRevert: () => void;
}) {
  const t = useMessages();
  return (
    <>
      <button className="primary" onClick={onApprove} disabled={!hasDraft}>{t.wizardApprove}</button>
      {approved && !hasDraft && (
        <p className="muted crop-notice">
          {t.wizardApproved} <button className="link" onClick={onRevert}>{t.wizardRevert}</button>
        </p>
      )}
    </>
  );
}
