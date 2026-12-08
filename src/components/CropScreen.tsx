// The crop screen: the current page as large as fits, the crop frame over
// it, and the control panel. Keyboard: arrows nudge the frame (Shift: 10 pt),
// Enter applies, PageUp/PageDown change page, Escape returns to the grid.
import { useEffect, useRef, useState } from "react";
import { useCrop, type CropState } from "../state/useCrop";
import type { Workspace } from "../state/useWorkspace";
import { CropFrame } from "./CropFrame";
import { CropPanel } from "./CropPanel";
import { PageImage } from "./PageImage";
import { usePageImage } from "./usePageImage";

const VIEW_PADDING_PX = 24;
const CROP_VIEW_PRIORITY = 2; // above grid thumbnails
const NUDGE_PT = 1;
const NUDGE_BIG_PT = 10;

/** Size of the element in CSS pixels, kept current as the window resizes. */
function useElementSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

function useCropKeys(crop: CropState, onDone: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;
      const step = e.shiftKey ? NUDGE_BIG_PT : NUDGE_PT;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      if (moves[e.key]) crop.nudge(...moves[e.key]);
      else if (e.key === "Enter") void crop.apply();
      else if (e.key === "PageDown") crop.go(1);
      else if (e.key === "PageUp") crop.go(-1);
      else if (e.key === "Escape") onDone();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [crop, onDone]);
}

type Props = { ws: Workspace; startKey: string; onDone: () => void };

export function CropScreen({ ws, startKey, onDone }: Props) {
  const crop = useCrop(ws, startKey);
  const viewRef = useRef<HTMLDivElement>(null);
  const avail = useElementSize(viewRef);
  const { page, display } = crop;
  const scale = Math.max(
    0,
    Math.min((avail.width - VIEW_PADDING_PX) / display.width, (avail.height - VIEW_PADDING_PX) / display.height),
  );
  const ready = !!page && scale > 0;
  const { url } = usePageImage(ws.thumbs, page ?? ws.pages[0], (page?.width ?? 0) * scale, ready, () => CROP_VIEW_PRIORITY);
  useCropKeys(crop, onDone);

  return (
    <main className="crop-screen">
      <div ref={viewRef} className="crop-view">
        {ready && (
          <PageImage page={page} url={url} widthPx={display.width * scale} showCrop={false} className="crop-page">
            <CropFrame
              frame={crop.draft}
              page={display}
              scale={scale}
              fixedSize={crop.fixedSize}
              onChange={crop.setFrame}
            />
          </PageImage>
        )}
      </div>
      <CropPanel crop={crop} pageCount={ws.pages.length} onDone={onDone} />
    </main>
  );
}
