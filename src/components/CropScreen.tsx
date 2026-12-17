// The adjust screen: the current page as large as fits (turned by the
// straightening being tried), the crop frame over it, and the control panel.
// Keyboard: arrows nudge the frame (Shift: 10 pt), [ and ] turn the page
// (Shift: 1°); the round handles outside the corners turn it with the
// mouse. Enter applies both, PageUp/PageDown change page, Escape
// returns to the grid. Leaving a page keeps the straightening tried on it.
import { useEffect } from "react";
import { ToolPagesPanel } from "./ToolPagesPanel";
import { SKEW_BIG_STEP_DEG, SKEW_STEP_DEG } from "../model/skew";
import { useCrop, type CropState } from "../state/useCrop";
import { useSkew, type SkewState } from "../state/useSkew";
import type { FinishTool } from "../state/leave-tool";
import type { ViewState } from "../state/useView";
import type { Workspace } from "../state/useWorkspace";
import { useMessages } from "../i18n/context";
import { CropFrame } from "./CropFrame";
import { CropPanel } from "./CropPanel";
import { PageImage } from "./PageImage";
import { RotateHandles } from "./RotateHandles";
import { useToolStage } from "./useToolStage";
import { usePageImage } from "./usePageImage";

/** Room around the page for the rotation handles outside its corners. */
const VIEW_PADDING_PX = 72;
const CROP_VIEW_PRIORITY = 2; // above grid thumbnails
const NUDGE_PT = 1;
const NUDGE_BIG_PT = 10;

type Nav = { go: (delta: number) => void; done: () => void };

function useCropKeys(crop: CropState, skew: SkewState, nav: Nav) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      const step = e.shiftKey ? NUDGE_BIG_PT : NUDGE_PT;
      const turn = e.shiftKey ? SKEW_BIG_STEP_DEG : SKEW_STEP_DEG;
      // With Shift, "[" and "]" arrive as "{" and "}" on US layouts.
      const turns: Record<string, number> = { "[": -turn, "{": -turn, "]": turn, "}": turn };
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      if (moves[e.key]) crop.nudge(...moves[e.key]);
      else if (turns[e.key]) skew.turn(turns[e.key]);
      else if (e.key === "Enter") void skew.apply().then(crop.apply);
      else if (e.key === "PageDown") nav.go(1);
      else if (e.key === "PageUp") nav.go(-1);
      else if (e.key === "Escape") nav.done();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [crop, skew, nav]);
}

type Props = {
  ws: Workspace;
  views: ViewState;
  startKey: string;
  onDone: () => void;
  /** Registers how this screen finishes when the user switches modes instead of pressing Done. */
  onFinishTool: (finish: FinishTool | undefined) => void;
};

export function CropScreen({ ws, views, startKey, onDone, onFinishTool }: Props) {
  const t = useMessages();
  const crop = useCrop(ws, startKey);
  const skew = useSkew(ws, crop.page);
  const { page, display } = crop;
  const { viewRef, scrollRef, scale } = useToolStage(display, VIEW_PADDING_PX, views.toolZoom);
  const ready = !!page && scale > 0;
  const { url } = usePageImage(ws.thumbs, page ?? ws.pages[0], (page?.width ?? 0) * scale, ready, () => CROP_VIEW_PRIORITY);
  // A straightening being tried is kept when leaving the page or the screen,
  // so what the preview showed is what gets saved.
  const nav: Nav = {
    go: (delta) => void skew.apply().then(() => crop.go(delta)),
    done: () => void skew.apply().then(onDone),
  };
  useCropKeys(crop, skew, nav);
  useEffect(() => {
    onFinishTool(() => skew.apply());
    return () => onFinishTool(undefined);
  }, [onFinishTool, skew]);
  const preview = page && { ...page, skew: skew.draft };

  return (
    <main className="crop-screen">
      <ToolPagesPanel ws={ws} views={views} currentKey={page?.key ?? null} onGo={nav.go} />
      <div ref={viewRef} className="crop-view">
        <div ref={scrollRef} className="stage-scroll">
        {ready && (
          <RotateHandles deg={skew.draft} onTurn={skew.setDraft} label={t.rotateHandle}>
          <PageImage page={preview ?? page} url={url} widthPx={display.width * scale} showCrop={false} className="crop-page">
            <CropFrame
              frame={crop.draft}
              page={display}
              scale={scale}
              fixedSize={crop.fixedSize}
              onChange={crop.setFrame}
            />
            {skew.guides && <div className="grid-guides" aria-hidden />}
          </PageImage>
          </RotateHandles>
        )}
        </div>
      </div>
      <CropPanel crop={crop} skew={skew} ws={ws} onGo={nav.go} onDone={nav.done} />
    </main>
  );
}
