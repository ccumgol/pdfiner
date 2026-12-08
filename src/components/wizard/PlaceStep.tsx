// Step 3: paper size and where the frame goes, shown on a pair of facing
// pages (odd and even) with the frame marked; the strip shows every page
// as it will be cropped.
import type { ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import { MM_TO_PT, orientedPaper, paperSize, rotatedSize, type PaperId } from "../../model/crop";
import type { PageRef } from "../../model/pages";
import type { PlaceOptions } from "../../model/wizard";
import type { WizardState } from "../../state/wizard/useWizard";
import type { WizardPaper, WizardPlace } from "../../state/wizard/useWizardPlace";
import type { Workspace } from "../../state/useWorkspace";
import { PageStrip } from "./PageStrip";
import { StagePage } from "./StagePage";
import { Approval, RunButton, WizardLayout } from "./common";

const PAPERS: PaperId[] = ["letter", "a4", "a5", "b5-iso", "b5-jis", "custom"];
const KEEP = "keep";
const PAIR_GAP_PX = 16;

type Props = { wiz: WizardState; ws: Workspace; selected: PageRef | undefined; onSelect: (key: string) => void; nav: ReactNode };

const mm = (pt: number) => Math.round(pt / MM_TO_PT);

/** "216×279 mm → 182×257 mm (width 84%, height 92%)" for the page shown. */
function ShrinkLine({ place, page }: { place: WizardPlace; page: PageRef }) {
  const t = useMessages();
  const size = place.paper === "keep" ? null : paperSize(place.paper, place.customMm);
  if (!size) return null;
  const display = rotatedSize(page, page.rotation);
  const paper = orientedPaper(size, display);
  const from = `${mm(display.width)}×${mm(display.height)} ${t.mm}`;
  const to = `${mm(paper.width)}×${mm(paper.height)} ${t.mm}`;
  const pct = (a: number, b: number) => Math.round((a / b) * 100);
  return <p className="muted crop-notice">{t.placeShrink(from, to, pct(paper.width, display.width), pct(paper.height, display.height))}</p>;
}

function MmInput({ value, onChange, disabled }: { value: number; onChange: (pt: number) => void; disabled: boolean }) {
  return (
    <input
      type="number"
      min={0}
      max={100}
      value={mm(value)}
      disabled={disabled}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value)) * MM_TO_PT)}
      className="wizard-mm"
    />
  );
}

function PositionFields({ place }: { place: WizardPlace }) {
  const t = useMessages();
  const o = place.options;
  const set = (patch: Partial<PlaceOptions>) => place.setOptions({ ...o, ...patch });
  return (
    <>
      <fieldset className="crop-field">
        <legend>{t.placeHorizontal}</legend>
        <label className="crop-radio">
          <input type="radio" name="place-h" checked={o.horizontal === "center"} onChange={() => set({ horizontal: "center" })} />
          {t.placeCenterH}
        </label>
        <label className="crop-radio">
          <input type="radio" name="place-h" checked={o.horizontal === "gutter"} onChange={() => set({ horizontal: "gutter" })} />
          {t.placeGutter} <MmInput value={o.gutterPt} disabled={o.horizontal !== "gutter"} onChange={(gutterPt) => set({ gutterPt })} /> {t.mm}
        </label>
      </fieldset>
      <fieldset className="crop-field">
        <legend>{t.placeVertical}</legend>
        <label className="crop-radio">
          <input type="radio" name="place-v" checked={o.vertical === "center"} onChange={() => set({ vertical: "center" })} />
          {t.placeCenterV}
        </label>
        <label className="crop-radio">
          <input type="radio" name="place-v" checked={o.vertical === "top"} onChange={() => set({ vertical: "top" })} />
          {t.placeTop} <MmInput value={o.topPt} disabled={o.vertical !== "top"} onChange={(topPt) => set({ topPt })} /> {t.mm}
        </label>
      </fieldset>
      <label className="crop-radio">
        <input type="checkbox" checked={o.mode === "mirror"} onChange={(e) => set({ mode: e.target.checked ? "mirror" : "content" })} />
        {t.placeMirror}
      </label>
      <label className="crop-radio">
        <input type="checkbox" checked={o.beyondPage} onChange={(e) => set({ beyondPage: e.target.checked })} />
        {t.placeBeyond}
      </label>
    </>
  );
}

const MOVE_MM = 1;
const MOVE_BIG_MM = 5;
const MOVES = [
  { dir: "left", label: "←", dx: -1, dy: 0 },
  { dir: "up", label: "↑", dx: 0, dy: -1 },
  { dir: "down", label: "↓", dx: 0, dy: 1 },
  { dir: "right", label: "→", dx: 1, dy: 0 },
] as const;

/** Moves the picked page's frame by hand, e.g. when the sheet lay off-centre on the scanner. */
function MoveFields({ place, page, number }: { place: WizardPlace; page: PageRef; number: number }) {
  const t = useMessages();
  return (
    <fieldset className="crop-field" disabled={!place.contents}>
      <legend>{t.placeMove(number)}</legend>
      <div className="skew-turns">
        {MOVES.map((m) => (
          <button
            key={m.dir}
            aria-label={t.placeMoveDirs[m.dir]}
            onClick={(e) => {
              const step = (e.shiftKey ? MOVE_BIG_MM : MOVE_MM) * MM_TO_PT;
              place.nudge(page.key, m.dx * step, m.dy * step);
            }}
          >
            {m.label}
          </button>
        ))}
        <button onClick={() => place.resetMove(page.key)} disabled={!place.moved(page.key)}>{t.placeMoveReset}</button>
      </div>
      <p className="muted crop-notice">{t.placeMoveHint}</p>
    </fieldset>
  );
}

function PaperFields({ place }: { place: WizardPlace }) {
  const t = useMessages();
  const setMm = (key: "width" | "height", v: string) => place.setCustomMm({ ...place.customMm, [key]: Number(v) });
  return (
    <>
      <label className="crop-field">
        {t.paper}
        <select value={place.paper} onChange={(e) => place.setPaper(e.target.value as WizardPaper)}>
          <option value={KEEP}>{t.placeKeep}</option>
          {PAPERS.map((id) => (
            <option key={id} value={id}>{t.paperNames[id]}</option>
          ))}
        </select>
      </label>
      {place.paper === "custom" && (
        <span className="crop-mm">
          <input type="number" min={10} max={2000} value={place.customMm.width} onChange={(e) => setMm("width", e.target.value)} />×
          <input type="number" min={10} max={2000} value={place.customMm.height} onChange={(e) => setMm("height", e.target.value)} />
          {t.mm}
        </span>
      )}
    </>
  );
}

export function PlaceStep({ wiz, ws, selected, onSelect, nav }: Props) {
  const t = useMessages();
  const { place, measure } = wiz;
  const index = selected ? wiz.preview.findIndex((p) => p.key === selected.key) : 0;
  const pairStart = index - (index % 2);
  const pair = wiz.preview.slice(pairStart, pairStart + 2);
  const items = wiz.preview.map((page, i) => ({ page, number: i + 1 }));
  return (
    <WizardLayout
      title={t.wizardSteps.place}
      strip={<PageStrip thumbs={ws.thumbs} items={items} selectedKey={selected?.key ?? null} onSelect={onSelect} />}
      stage={(box) => (
        <div className="wizard-pair">
          {pair.map((p) => (
            <StagePage
              key={p.key}
              thumbs={ws.thumbs}
              page={p}
              frame
              box={{ width: (box.width - PAIR_GAP_PX) / 2, height: box.height }}
            />
          ))}
        </div>
      )}
      panel={
        <>
          <p>{t.placeIntro}</p>
          <PaperFields place={place} />
          {place.keep ? (
            <p className="muted crop-notice">{t.placeKeepNote}</p>
          ) : (
            <>
              {selected && <ShrinkLine place={place} page={selected} />}
              <PositionFields place={place} />
              <RunButton measure={measure} label={t.placeDetect} onRun={() => void place.detect(wiz.preview)} disabled={!place.paperReady} />
              {!place.contents && <p className="muted crop-notice">{t.placeNeedsDetect}</p>}
              {selected && place.contents && <MoveFields place={place} page={selected} number={index + 1} />}
            </>
          )}
          <Approval
            hasDraft={!!place.draft}
            approved={place.approved}
            onApprove={() => void place.approve()}
            onRevert={() => void place.revert()}
          />
        </>
      }
      nav={nav}
    />
  );
}
