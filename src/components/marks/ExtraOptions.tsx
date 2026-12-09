// Style options of the tools brought over from ReMarkup: pen kind, mosaic
// effect and strength, round spotlight, magnifier zoom. Shown for the
// current tool or the selected mark.
import { useMessages } from "../../i18n/context";
import type { EditTextMark, MosaicEffect, PenKind } from "../../model/marks";
import type { AnnotateState } from "../../state/useAnnotate";

const PENS: readonly PenKind[] = ["pen", "brush", "pencil", "marker"];
const MOSAICS: readonly MosaicEffect[] = ["pixelate", "blur"];
const STRENGTHS = [4, 6, 8, 12, 16, 24];
const ZOOMS = [1.5, 2, 3, 4];
const SIZE_STEP_PT = 0.5;

/** Size and font of a selected rewritten line, and what it said before. */
function EditTextOptions({ st, m }: { st: AnnotateState; m: EditTextMark }) {
  const t = useMessages();
  return (
    <>
      <label className="annotate-field">
        {t.markFontSize}
        <input
          type="number"
          min={1}
          step={SIZE_STEP_PT}
          value={m.size}
          onChange={(e) => {
            const size = Number(e.target.value);
            if (size > 0) st.setStyle({ fontSize: size });
          }}
        />
      </label>
      <label className="annotate-field">
        <input type="checkbox" checked={m.serif} onChange={(e) => st.setStyle({ serif: e.target.checked })} />
        {t.markSerif}
      </label>
      <span className="muted edit-original" title={m.original}>{t.markEditOriginal(m.original)}</span>
    </>
  );
}

export function ExtraOptions({ st }: { st: AnnotateState }) {
  const t = useMessages();
  const kind = st.selected?.kind;
  const uses = (k: string) => st.tool === k || kind === k;
  const pen = st.selected?.kind === "ink" ? (st.selected.pen ?? "pen") : st.style.pen;
  const mosaic = st.selected?.kind === "mosaic" ? st.selected : null;
  const spotlight = st.selected?.kind === "spotlight" ? st.selected : null;
  const magnifier = st.selected?.kind === "magnifier" ? st.selected : null;
  return (
    <>
      {st.selected?.kind === "edittext" && <EditTextOptions st={st} m={st.selected} />}
      {uses("ink") && (
        <label className="annotate-field">
          {t.markPen}
          <select value={pen} onChange={(e) => st.setStyle({ pen: e.target.value as PenKind })}>
            {PENS.map((p) => <option key={p} value={p}>{t.markPens[p]}</option>)}
          </select>
        </label>
      )}
      {uses("mosaic") && (
        <>
          <label className="annotate-field">
            {t.markMosaic}
            <select value={mosaic?.effect ?? st.style.mosaic} onChange={(e) => st.setStyle({ mosaic: e.target.value as MosaicEffect })}>
              {MOSAICS.map((m) => <option key={m} value={m}>{t.markMosaics[m]}</option>)}
            </select>
          </label>
          <label className="annotate-field">
            {t.markStrength}
            <select value={mosaic?.strength ?? st.style.strength} onChange={(e) => st.setStyle({ strength: Number(e.target.value) })}>
              {STRENGTHS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </>
      )}
      {uses("spotlight") && (
        <label className="annotate-field">
          <input type="checkbox" checked={spotlight?.round ?? st.style.round} onChange={(e) => st.setStyle({ round: e.target.checked })} />
          {t.markRound}
        </label>
      )}
      {uses("magnifier") && (
        <label className="annotate-field">
          {t.markZoom}
          <select value={magnifier?.zoom ?? st.style.zoom} onChange={(e) => st.setStyle({ zoom: Number(e.target.value) })}>
            {ZOOMS.map((z) => <option key={z} value={z}>{z}×</option>)}
          </select>
        </label>
      )}
    </>
  );
}
