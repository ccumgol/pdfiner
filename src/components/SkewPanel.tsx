// The "Straighten" part of the adjust panel: fine rotation buttons and a
// slider, detection for this page or every page in scope, level guides and
// the save-time choice to store straightened scans as new images.
import { useMessages } from "../i18n/context";
import { formatSkew, SKEW_BIG_STEP_DEG, SKEW_STEP_DEG } from "../model/skew";
import type { SkewNotice, SkewState } from "../state/useSkew";
import type { Workspace } from "../state/useWorkspace";

const SLIDER_RANGE_DEG = 5;
const TURNS = [-SKEW_BIG_STEP_DEG, -SKEW_STEP_DEG, SKEW_STEP_DEG, SKEW_BIG_STEP_DEG];

type Props = { skew: SkewState; ws: Workspace; targets: () => ReadonlySet<string> };

function NoticeLine({ notice }: { notice: SkewNotice }) {
  const t = useMessages();
  if (notice.key === "progress") return <p className="muted crop-notice">{t.skewProgress(notice.n, notice.total)}</p>;
  if (notice.key === "done") return <p className="muted crop-notice">{t.skewDone(notice.n)}</p>;
  return <p className="status-error crop-notice">{notice.key === "skewNone" ? t.skewNone : t.errorRender}</p>;
}

export function SkewPanel({ skew, ws, targets }: Props) {
  const t = useMessages();
  const label = (d: number) => `${d > 0 ? "+" : "−"}${Math.abs(d)}°`;
  return (
    <fieldset className="crop-field" disabled={skew.busy}>
      <legend>
        {t.skewTitle} <strong className="skew-value">{formatSkew(skew.draft)}</strong>
      </legend>
      <div className="skew-turns">
        {TURNS.map((d) => (
          <button key={d} onClick={() => skew.turn(d)} aria-label={t.skewTurn(label(d))}>{label(d)}</button>
        ))}
      </div>
      <input
        type="range"
        min={-SLIDER_RANGE_DEG}
        max={SLIDER_RANGE_DEG}
        step={SKEW_STEP_DEG}
        value={skew.draft}
        onChange={(e) => skew.setDraft(Number(e.target.value))}
        aria-label={t.skewTitle}
      />
      <div className="crop-actions">
        <button onClick={() => void skew.detect()}>{t.skewAuto}</button>
        <button className="primary" onClick={() => void skew.apply()} disabled={!skew.changed}>{t.skewApply}</button>
      </div>
      <button onClick={() => void skew.autoAll(targets())}>{t.skewAutoScope}</button>
      {skew.notice && <NoticeLine notice={skew.notice} />}
      <label className="crop-radio">
        <input type="checkbox" checked={skew.guides} onChange={(e) => skew.setGuides(e.target.checked)} />
        {t.guides}
      </label>
      <label className="crop-radio">
        <input type="checkbox" checked={ws.resaveImages} onChange={(e) => ws.setResaveImages(e.target.checked)} />
        {t.resaveImages}
      </label>
    </fieldset>
  );
}
