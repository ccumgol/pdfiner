// Loads a page image from the ThumbnailStore while `enabled`, at a resolution
// that stays sharp when the image is shown `pagePx` CSS pixels wide (the
// whole, uncropped page). Requested widths are rounded up to a step so
// nearby sizes share cache entries.
import { useContext, useEffect, useState } from "react";
import type { ThumbnailStore } from "../engine/thumbnails";
import type { PageRef } from "../model/pages";
import { AnnotsShownContext } from "./annots-context";

const WIDTH_STEP_PX = 80;
/** Renders beyond this width add memory but no visible detail on screen. */
const MAX_WIDTH_PX = 4000;

export function requestWidth(pagePx: number, devicePixelRatio: number): number {
  const wanted = Math.ceil((pagePx * devicePixelRatio) / WIDTH_STEP_PX) * WIDTH_STEP_PX;
  return Math.min(Math.max(wanted, WIDTH_STEP_PX), MAX_WIDTH_PX);
}

export function usePageImage(
  thumbs: ThumbnailStore,
  page: PageRef,
  pagePx: number,
  enabled: boolean,
  priority: () => number,
) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { docId, srcIndex, width } = page;
  const shown = useContext(AnnotsShownContext);
  // Pages without annotations of their own look the same either way.
  const annots = shown.annots || !page.annots;
  const signed = shown.signed || !page.signed;
  const widthPx = requestWidth(pagePx, window.devicePixelRatio);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const req = thumbs.request(docId, srcIndex, widthPx, width, priority(), { annots, signed });
    req.promise
      .then((next) => {
        if (cancelled) return;
        setUrl(next);
        setFailed(false);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      req.cancel();
      // The cache owns the URL. Keep showing the old image until a new one
      // arrives, so resizing does not flash; clear it only when disabled.
    };
    // priority is read once per request on purpose.
  }, [enabled, thumbs, docId, srcIndex, widthPx, width, annots, signed]);

  useEffect(() => {
    if (!enabled) setUrl(null);
  }, [enabled]);

  return { url, failed };
}
