// Step 2: detect the tilt of every page, see unusual or unmeasured pages in
// the strip, and fix the picked page right on the stage (corner handles,
// buttons, slider) before approving.
import type { ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import type { PageRef } from "../../model/pages";
import { formatSkew, SKEW_BIG_STEP_DEG, SKEW_STEP_DEG } from "../../model/skew";
import type { WizardState } from "../../state/wizard/useWizard";
import type { WizardSkew } from "../../state/wizard/useWizardSkew";
import type { Workspace } from "../../state/useWorkspace";
import { RotateHandles } from "../RotateHandles";
import { PageStrip } from "./PageStrip";
import { StagePage } from "./StagePage";
import { Approval, RunButton, WizardLayout } from "./common";

const SLIDER_RANGE_DEG = 5;
const TURNS = [-SKEW_BIG_STEP_DEG, -SKEW_STEP_DEG, SKEW_STEP_DEG, SKEW_BIG_STEP_DEG];

type Props = { wiz: WizardState; ws: Workspace; selected: PageRef | undefined; onSelect: (key: string) => void; nav: ReactNode };

/** Quarter turns of the picked page or of every page; the paper turns with the page. */
function QuarterTurns({ skew, selected, pages, disabled }: { skew: WizardSkew; selected: PageRef | undefined; pages: readonly PageRef[]; disabled: boolean }) {
  const t = useMessages();
  const row = (label: string, targets: readonly PageRef[]) => (
    <div className="skew-turns">
      <span className="muted">{label}</span>
      <button onClick={() => skew.turn(targets, -90)} disabled={targets.length === 0}>{t.skewTurnLeft}</button>
      <button onClick={() => skew.turn(targets, 90)} disabled={targets.length === 0}>{t.skewTurnRight}</button>
    </div>
  );
  return (
    <fieldset className="crop-field" disabled={disabled}>
      <legend>{t.skewQuarter}</legend>
      {row(t.skewThisPage, selected ? [selected] : [])}
      {row(t.skewAllPages, pages)}
      <p className="muted crop-notice">{t.skewQuarterHint}</p>
    </fieldset>
  );
}

export function SkewStep({ wiz, ws, selected, onSelect, nav }: Props) {
  const t = useMessages();
  const { skew, measure } = wiz;
  const busy = !!measure.progress;
  const items = wiz.preview.map((page, i) => {
    const measured = skew.measured.has(page.key);
    const unusual = skew.outliers.has(page.key);
    const note = !measured ? t.skewNotMeasured : `${formatSkew(skew.angleOf(page))}${unusual ? ` ⚠ ${t.skewUnusual}` : ""}`;
    return { page, number: i + 1, note: skew.measured.size > 0 || page.skew ? note : undefined, warn: unusual };
  });
  const number = selected ? wiz.preview.findIndex((p) => p.key === selected.key) + 1 : 0;
  const deg = selected ? skew.angleOf(selected) : 0;
  const turnTo = (d: number) => selected && skew.setAngle(selected.key, d);
  const label = (d: number) => `${d > 0 ? "+" : "−"}${Math.abs(d)}°`;

  return (
    <WizardLayout
      title={t.wizardSteps.skew}
      strip={<PageStrip thumbs={ws.thumbs} items={items} selectedKey={selected?.key ?? null} onSelect={onSelect} />}
      stage={(box) =>
        selected && (
          <RotateHandles deg={deg} onTurn={turnTo} label={t.rotateHandle}>
            <StagePage thumbs={ws.thumbs} page={selected} box={box} frame>
              <div className="grid-guides" aria-hidden />
            </StagePage>
          </RotateHandles>
        )
      }
      panel={
        <>
          <p>{t.skewIntro}</p>
          <QuarterTurns skew={skew} selected={selected} pages={ws.pages} disabled={busy} />
          <RunButton measure={measure} label={t.skewDetectAll} onRun={() => void skew.detectAll()} />
          {skew.measured.size > 0 && <p className="muted crop-notice">{t.skewFound(skew.measured.size, ws.pages.length)}</p>}
          {selected && (
            <fieldset className="crop-field" disabled={busy}>
              <legend>
                {t.skewPageAngle(number)} <strong className="skew-value">{formatSkew(deg)}</strong>
              </legend>
              <div className="skew-turns">
                {TURNS.map((d) => (
                  <button key={d} onClick={() => turnTo(deg + d)} aria-label={t.skewTurn(label(d))}>{label(d)}</button>
                ))}
              </div>
              <input
                type="range"
                min={-SLIDER_RANGE_DEG}
                max={SLIDER_RANGE_DEG}
                step={SKEW_STEP_DEG}
                value={deg}
                onChange={(e) => turnTo(Number(e.target.value))}
                aria-label={t.skewTitle}
              />
              <button onClick={() => void skew.detectOne(selected)}>{t.skewDetectThis}</button>
            </fieldset>
          )}
          <Approval
            hasDraft={!!skew.draft}
            approved={skew.approved}
            onApprove={() => void skew.approve()}
            onRevert={() => void skew.revert()}
          />
        </>
      }
      nav={nav}
    />
  );
}
