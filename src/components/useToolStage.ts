// The middle of a full-screen tool (annotate, crop): one page, fitted to the
// view and enlarged by the tool's zoom, scrolling once it is larger.
import { useRef } from "react";
import type { ToolZoom } from "../state/useView";
import { useElementSize } from "./useElementSize";
import { useWheelZoom } from "./useWheelZoom";

export function useToolStage(page: { width: number; height: number }, padding: number, zoom: ToolZoom) {
  // The outer box is measured: scroll bars in the inner one must not change the fit.
  const viewRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const avail = useElementSize(viewRef);
  const fit = Math.max(0, Math.min((avail.width - padding) / page.width, (avail.height - padding) / page.height));
  useWheelZoom(scrollRef, zoom.level, zoom.by, ".crop-page");
  /** CSS pixels per point. */
  return { viewRef, scrollRef, scale: fit * zoom.level };
}
