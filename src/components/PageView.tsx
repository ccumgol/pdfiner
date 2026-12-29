// The pages themselves in the middle of the window (with the page sidebar):
// fitted to the window, one spread at a time or all of them scrolling, one
// or two pages side by side. Images load only for spreads near the screen.
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { displaySize, type PageRef } from "../model/pages";
import { fitScale, spreadOf, spreads, type ViewSettings } from "../model/view";
import type { Workspace } from "../state/useWorkspace";
import { FindMarks } from "./FindMarks";
import { PageImage, pixelsPerPoint } from "./PageImage";
import { useElementSize } from "./useElementSize";
import { usePageImage } from "./usePageImage";
import { useWheelZoom } from "./useWheelZoom";

const GAP_PX = 16;
const PAD_PX = 24;
const VIEW_MARGIN = "600px";
const PRIORITY = 2;

type Props = {
  ws: Workspace;
  view: ViewSettings;
  currentKey: string | null;
  /** The page now in view changed (by scrolling or paging). */
  onCurrent: (key: string) => void;
  /** Changes when the current page was picked elsewhere: scroll to it. */
  jump: number;
  /** Zooms by a factor (the wheel with Cmd/Ctrl). */
  onZoomBy: (factor: number) => void;
  onContextMenu: (e: MouseEvent) => void;
};

function ViewPage({ ws, page, scale, root }: { ws: Workspace; page: PageRef; scale: number; root: Element | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const widthPx = displaySize(page).width * scale;
  const pagePx = page.width * pixelsPerPoint(page.crop ?? page, page, widthPx);
  const { url } = usePageImage(ws.thumbs, page, pagePx, near && widthPx > 0, () => PRIORITY);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver((e) => setNear(e.some((x) => x.isIntersecting)), {
      root,
      rootMargin: VIEW_MARGIN,
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [root]);

  return (
    <div ref={boxRef} className="view-page" data-view-key={page.key}>
      <PageImage page={page} url={url} widthPx={widthPx} showCrop pageOverlay={<FindMarks pageKey={page.key} />} />
    </div>
  );
}

/** The spread whose box holds the middle of the scroll area. */
function spreadInView(root: HTMLElement): number | null {
  const middle = root.getBoundingClientRect().top + root.clientHeight / 2;
  for (const el of root.querySelectorAll<HTMLElement>("[data-spread]")) {
    const r = el.getBoundingClientRect();
    if (r.top <= middle + GAP_PX && r.bottom >= middle - GAP_PX) return Number(el.dataset.spread);
  }
  return null;
}

export function PageView({ ws, view, currentKey, onCurrent, jump, onZoomBy, onContextMenu }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const size = useElementSize(rootRef);
  const groups = spreads(ws.pages.length, view.twoUp);
  const index = Math.max(0, ws.order.indexOf(currentKey ?? ""));
  const current = spreadOf(index, view.twoUp);
  const shown = view.continuous ? groups.map((_, g) => g) : [current];
  const room = { width: size.width - 2 * PAD_PX, height: size.height - 2 * PAD_PX };

  useWheelZoom(rootRef, view.zoom, onZoomBy, ".view-page");

  // Scroll to a page picked in the sidebar or by paging.
  useEffect(() => {
    const el = rootRef.current?.querySelector(`[data-spread="${current}"]`);
    el?.scrollIntoView({ block: "start" });
    // Only when asked to (jump), not on every scroll-driven change.
  }, [jump, view.continuous, view.twoUp]);

  const onScroll = () => {
    const root = rootRef.current;
    if (!root || !view.continuous) return;
    const g = spreadInView(root);
    const key = g === null ? undefined : ws.pages[groups[g][0]]?.key;
    if (key && g !== current) onCurrent(key);
  };

  return (
    <div ref={rootRef} className={`page-view ${view.continuous ? "continuous" : ""}`} onScroll={onScroll} onContextMenu={onContextMenu}>
      {shown.map((g) => {
        const pages = groups[g].map((i) => ws.pages[i]);
        const scale = fitScale(pages.map(displaySize), room, view.fit, GAP_PX) * view.zoom;
        return (
          <div key={pages.map((p) => p.key).join("+")} className="spread" data-spread={g}>
            {pages.map((p) => (
              <ViewPage key={p.key} ws={ws} page={p} scale={scale} root={rootRef.current} />
            ))}
          </div>
        );
      })}
    </div>
  );
}
