// Style options of the tools brought over from ReMarkup: pen kind, mosaic
// effect and strength, round spotlight, magnifier zoom. Shown for the
// current tool or the selected mark.
import { useState } from "react";
import { useMessages } from "../../i18n/context";
import { fontLabel, missingChars } from "../../model/font-reuse";
import { WebFontTip } from "./WebFontTip";
import { WebFontWeight } from "./WebFontWeight";
import { parseWebFont } from "../../model/web-font";
import { toolOf } from "../../model/mark-draft";
import type { EditTextMark, MosaicEffect, PenKind } from "../../model/marks";
import type { AnnotateState } from "../../state/useAnnotate";
import { canUseGoogleFonts } from "../../platform/files";
import { MarkerOptions } from "./MarkerOptions";
import { FontSizeField } from "./FontSizeField";
import { GoogleFontDialog } from "./GoogleFontDialog";

const PENS: readonly PenKind[] = ["pen", "brush", "pencil"];
const MOSAICS: readonly MosaicEffect[] = ["pixelate", "blur"];
const STRENGTHS = [4, 6, 8, 12, 16, 24];
const ZOOMS = [1.5, 2, 3, 4];

/** Size and font of a selected rewritten line, and what it said before. */
function EditTextOptions({ st, m }: { st: AnnotateState; m: EditTextMark }) {
  const t = useMessages();
  return (
    <>
      <FontSizeField value={m.size} onChange={(fontSize) => st.setStyle({ fontSize })} />
      {m.originalFont && (
        <label className="annotate-field">
          <input type="checkbox" checked={m.keepFont !== false} onChange={(e) => st.setStyle({ keepFont: e.target.checked })} />
          {t.markKeepFont}
        </label>
      )}
      <label className="annotate-field">
        <input type="checkbox" checked={m.serif} onChange={(e) => st.setStyle({ serif: e.target.checked })} />
        {t.markSerif}
      </label>
      {canUseGoogleFonts && <WebFontChoice st={st} m={m} />}
      <FontNote m={m} />
      <span className="muted edit-original" title={m.original}>{t.markEditOriginal(m.original)}</span>
    </>
  );
}

/** The line's font: a built-in Nanum font, or a Google font picked from the search. */
function WebFontChoice({ st, m }: { st: AnnotateState; m: EditTextMark }) {
  const t = useMessages();
  const [searching, setSearching] = useState(false);
  return (
    <div className="annotate-field font-choice">
      <span>{t.webFont}: <b>{m.webFont ? parseWebFont(m.webFont).family : t.webFontBundled(m.serif)}</b></span>
      {m.webFont && <WebFontWeight webFont={m.webFont} onPick={(webFont) => st.setStyle({ webFont, keepFont: false })} />}
      <button type="button" data-tip={t.webFontPickHint} onClick={() => setSearching(true)}>{t.webFontPick}</button>
      {m.webFont && <button type="button" onClick={() => st.setStyle({ webFont: "" })}>{t.webFontReset}</button>}
      {m.webFont && <span className="muted small">{t.webFontNote}</span>}
      <WebFontTip m={m} className="edit-font-note" />
      <GoogleFontDialog open={searching} onClose={() => setSearching(false)} onPick={(webFont) => st.setStyle({ webFont, keepFont: false })} />
    </div>
  );
}

/** Which font the line is saved in, and why when it is not the original. */
function FontNote({ m }: { m: EditTextMark }) {
  const t = useMessages();
  if (!m.originalFont || m.keepFont === false) return null;
  const missing = missingChars(m.text, m.originalFont);
  const note = missing.length === 0 ? t.markFontKept(fontLabel(m.originalFont.name)) : t.markFontMissing(missing.join(" "), m.serif);
  return <span className="muted edit-font-note" role="status">{note}</span>;
}

export function ExtraOptions({ st }: { st: AnnotateState }) {
  const t = useMessages();
  const kind = st.selected ? toolOf(st.selected) : undefined;
  const uses = (k: string) => st.tool === k || kind === k;
  const pen = kind === "ink" && st.selected?.kind === "ink" ? (st.selected.pen ?? "pen") : st.style.pen;
  const mosaic = st.selected?.kind === "mosaic" ? st.selected : null;
  const spotlight = st.selected?.kind === "spotlight" ? st.selected : null;
  const magnifier = st.selected?.kind === "magnifier" ? st.selected : null;
  return (
    <>
      {st.selected?.kind === "edittext" && <EditTextOptions st={st} m={st.selected} />}
      {uses("marker") && <MarkerOptions st={st} />}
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
