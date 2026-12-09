// Controls beside the page on the adjust screen: page navigation, scope,
// straightening, then paper size, odd/even mirroring, content detection,
// apply and remove for the crop.
import { useMessages } from "../i18n/context";
import type { CropScope, PaperId } from "../model/crop";
import type { CropState } from "../state/useCrop";
import type { SkewState } from "../state/useSkew";
import type { Workspace } from "../state/useWorkspace";
import { SkewPanel } from "./SkewPanel";

const PAPERS: PaperId[] = ["free", "letter", "a4", "a5", "b5-iso", "b5-jis", "custom"];
const SCOPES: CropScope[] = ["current", "selected", "all", "odd", "even"];

type Props = {
  crop: CropState;
  skew: SkewState;
  ws: Workspace;
  onGo: (delta: number) => void;
  onDone: () => void;
};

function CustomSize({ crop }: { crop: CropState }) {
  const t = useMessages();
  const set = (key: "width" | "height") => (value: string) =>
    crop.setCustomMm({ ...crop.customMm, [key]: Number(value) });
  return (
    <label className="crop-field">
      {t.customSize}
      <span className="crop-mm">
        <input type="number" min={10} max={2000} value={crop.customMm.width} onChange={(e) => set("width")(e.target.value)} />
        ×
        <input type="number" min={10} max={2000} value={crop.customMm.height} onChange={(e) => set("height")(e.target.value)} />
      </span>
    </label>
  );
}

function ScopeField({ crop }: { crop: CropState }) {
  const t = useMessages();
  return (
    <fieldset className="crop-field">
      <legend>{t.scope}</legend>
      {SCOPES.map((s) => (
        <label key={s} className="crop-radio">
          <input type="radio" name="crop-scope" checked={crop.scope === s} onChange={() => crop.setScope(s)} />
          {t.scopes[s]}
        </label>
      ))}
    </fieldset>
  );
}

export function CropPanel({ crop, skew, ws, onGo, onDone }: Props) {
  const t = useMessages();
  const pageCount = ws.pages.length;
  return (
    <aside className="crop-panel props-panel" aria-label={t.panelProperties}>
      <h2 className="panel-title">{t.panelProperties} · {t.crop.replace("…", "")}</h2>
      <div className="crop-nav">
        <button onClick={() => onGo(-1)} disabled={crop.index === 0} aria-label={t.prevPage}>◀</button>
        <span>{t.pageOf(crop.index + 1, pageCount)}</span>
        <button onClick={() => onGo(1)} disabled={crop.index >= pageCount - 1} aria-label={t.nextPage}>▶</button>
      </div>

      <ScopeField crop={crop} />
      <SkewPanel skew={skew} ws={ws} targets={crop.targets} />

      <h3 className="crop-heading">{t.cropTitle}</h3>
      <label className="crop-field">
        {t.paper}
        <select value={crop.paper} onChange={(e) => crop.setPaper(e.target.value as PaperId)}>
          {PAPERS.map((id) => (
            <option key={id} value={id}>{t.paperNames[id]}</option>
          ))}
        </select>
      </label>
      {crop.paper === "custom" && <CustomSize crop={crop} />}

      <button onClick={() => void crop.detect(skew.draft)}>{t.detect}</button>
      {crop.notice && <p className="status-error crop-notice">{crop.notice === "detectNone" ? t.detectNone : t.errorRender}</p>}

      <label className="crop-radio">
        <input type="checkbox" checked={crop.mirror} onChange={(e) => crop.setMirror(e.target.checked)} />
        {t.mirrorOpposite}
      </label>

      <div className="crop-actions">
        <button className="primary" onClick={() => void crop.apply()}>{t.applyCrop}</button>
        <button onClick={() => void crop.remove()}>{t.removeCrop}</button>
      </div>
      <p className="muted crop-hint">{t.cropHint}</p>
      <button onClick={onDone}>{t.cropDone}</button>
    </aside>
  );
}
