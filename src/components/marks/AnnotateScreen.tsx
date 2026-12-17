// The annotate screen: one page as large as fits (or zoomed in), as it will be saved
// (cropped and turned), with tools to add text boxes, pictures, whiteout,
// shapes, highlights, notes, pen strokes and signatures. Keys: Delete removes
// the selected mark, Escape deselects (then returns to the grid),
// PageUp/PageDown change page. Cmd/Ctrl+Z is handled by the app.
import { useEffect, useRef } from "react";
import { ToolPagesPanel } from "../ToolPagesPanel";
import { useMessages } from "../../i18n/context";
import { rotatedSize } from "../../model/crop";
import { displayToPage, type Point } from "../../model/marks";
import { useAnnotate, type AnnotateState } from "../../state/useAnnotate";
import type { FinishTool } from "../../state/leave-tool";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";
import { PageImage } from "../PageImage";
import { useToolStage } from "../useToolStage";
import { usePageImage } from "../usePageImage";
import { AnnotateBar } from "./AnnotateBar";
import { MarkCanvas } from "./MarkCanvas";
import { SignatureDialog } from "./SignatureDialog";
import { StampDialog } from "./StampDialog";
import { CarriedGhost, useSavedPicks } from "./SavedPicks";
import { useCarry } from "./useCarry";
import { usePlacing, type Placeable } from "./usePlacing";
import { FormLayer } from "./FormLayer";
import { useTextLines } from "./useTextLines";
import { fieldsOn } from "../../model/forms";

const VIEW_PADDING_PX = 32;
const VIEW_PRIORITY = 2;

type Props = {
  ws: Workspace;
  views: ViewState;
  startKey: string;
  onDone: () => void;
  /** Registers how this screen finishes when the user switches modes instead of pressing Done. */
  onFinishTool: (finish: FinishTool | undefined) => void;
};

function useAnnotateKeys(st: AnnotateState, onDone: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      if ((e.key === "Delete" || e.key === "Backspace") && st.selected) st.removeSelected();
      else if (e.key === "Escape") (st.selected ? st.select(null) : onDone());
      else if (e.key === "PageDown") st.go(1);
      else if (e.key === "PageUp") st.go(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [st, onDone]);
}

/** Opening on a page of a form document starts with the fill tool. */
function startsOnForm(ws: Workspace, key: string): boolean {
  const docId = ws.pages.find((p) => p.key === key)?.docId;
  return ws.sources.some((s) => s.docId === docId && s.fields.length > 0);
}

export function AnnotateScreen({ ws, views, startKey, onDone, onFinishTool }: Props) {
  const t = useMessages();
  const st = useAnnotate(ws, startKey, startsOnForm(ws, startKey) ? "form" : "select");
  const boxRef = useRef<HTMLDivElement>(null);
  const { page } = st;
  const area = page.crop ?? { x: 0, y: 0, width: page.width, height: page.height };
  const shown = rotatedSize(area, page.rotation);
  const { viewRef, scrollRef, scale } = useToolStage(shown, VIEW_PADDING_PX, views.toolZoom);
  const widthPx = shown.width * scale;
  const pagePx = page.width * (scale || 0);
  const { url } = usePageImage(ws.thumbs, page, pagePx, scale > 0, () => VIEW_PRIORITY);
  useAnnotateKeys(st, onDone);
  useEffect(() => {
    onFinishTool(() => st.finishEditing());
    return () => onFinishTool(undefined);
  }, [onFinishTool, st]);
  const lines = useTextLines(ws, page, st.tool === "edittext");
  const noLines = st.tool === "edittext" && lines.status === "ready" && lines.lines.lines.length === 0;

  const toPage = (clientX: number, clientY: number): Point => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || scale <= 0) return { x: 0, y: 0 };
    return displayToPage({ x: (clientX - r.left) / scale, y: (clientY - r.top) / scale }, page.rotation, area);
  };

  /** The page point in the middle of what is on screen (the page's own middle when all of it is). */
  const inView = (): Point => {
    const r = scrollRef.current?.getBoundingClientRect();
    return r ? toPage(r.left + r.width / 2, r.top + r.height / 2) : { x: area.x + area.width / 2, y: area.y + area.height / 2 };
  };
  const place = usePlacing(ws, st, area, t, inView);
  const { carried, press } = useCarry<Placeable>((item, x, y) => {
    const onPage = boxRef.current?.contains(document.elementFromPoint(x, y)) ?? false;
    if (onPage) place.put(item, toPage(x, y));
    return onPage;
  });
  const withSaved = useSavedPicks({ place, carrying: carried !== null, press });
  const ghost = carried && place.shownSize(carried.item);
  const docFields = ws.sources.find((s) => s.docId === page.docId)?.fields ?? [];
  const fields = fieldsOn(docFields, page);

  return (
    <main className="annotate-screen">
      <AnnotateBar st={st} hasForm={docFields.length > 0} place={place} withSaved={withSaved} />
      {carried && ghost && <CarriedGhost carried={carried} size={{ width: ghost.width * scale, height: ghost.height * scale }} />}
      <div className="annotate-body">
      <ToolPagesPanel ws={ws} views={views} currentKey={page.key} onGo={st.go} />
      <div ref={viewRef} className="annotate-view">
        <div ref={scrollRef} className="stage-scroll">
        {scale > 0 && (
          <div ref={boxRef}>
            <PageImage
              page={page}
              url={url}
              widthPx={widthPx}
              showCrop
              className="crop-page"
              pageLayer={
                <>
                  <MarkCanvas st={st} size={{ width: page.width, height: page.height }} scale={scale} toPage={toPage}
                    lines={lines.status === "ready" ? lines.lines : undefined}
                  />
                  {st.tool === "form" && <FormLayer page={page} fields={fields} fill={ws.fillField} />}
                </>
              }
            />
          </div>
        )}
        </div>
      </div>
      <aside className="side-panel props-panel annotate-panel" aria-label={t.panelProperties}>
        <h2 className="panel-title">{t.panelProperties} · {t.annotate.replace("…", "")}</h2>
        <div className="annotate-nav">
          <button onClick={() => st.go(-1)} disabled={st.index === 0} aria-label={t.annotatePrev}>‹</button>
          <span>{t.annotatePage(st.index + 1, ws.pages.length)}</span>
          <button onClick={() => st.go(1)} disabled={st.index >= ws.pages.length - 1} aria-label={t.annotateNext}>›</button>
        </div>
        <p className="muted annotate-hint">{st.tool === "form" && fields.length === 0 ? t.formNone : t.markHint[st.tool]}</p>
        {noLines && <p className="status">{t.markEditNoLines}</p>}
        {st.tool === "edittext" && lines.status === "failed" && <p className="status status-error" role="alert">{lines.message}</p>}
        {place.error && <p className="status status-error" role="alert">{place.error}</p>}
        <label className="annotate-field" title={t.flattenHint}>
          <input type="checkbox" checked={ws.flattenMarks} onChange={(e) => ws.setFlattenMarks(e.target.checked)} />
          {t.flattenOnSave}
        </label>
        <button className="primary" onClick={() => { st.finishEditing(); onDone(); }}>{t.annotateDone}</button>
      </aside>
      </div>
      <input
        ref={place.fileRef}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        onChange={(e) => {
          void place.onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <StampDialog open={place.stamping} onClose={() => place.setStamping(false)} onPick={(saved) => place.put({ kind: "stamp", saved })} />
      <SignatureDialog open={place.signing} onCancel={() => place.setSigning(false)} onPick={(saved) => place.put({ kind: "signature", saved })} />
    </main>
  );
}
