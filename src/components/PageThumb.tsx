// One page thumbnail. Renders while near the viewport (images come from the
// ThumbnailStore cache when possible); crop and rotation are shown with CSS.
import { TAG_COLORS } from "../model/page-tags";
import { useEffect, useRef, useState } from "react";
import type { ThumbnailStore } from "../engine/thumbnails";
import { useMessages } from "../i18n/context";
import type { PageRef } from "../model/pages";
import { PageImage, pixelsPerPoint } from "./PageImage";
import { usePageImage } from "./usePageImage";

export const THUMB_WIDTH_PX = 160;
const VIEW_MARGIN = "800px";
// The grid scrolls inside this element; observing against the viewport would
// ignore VIEW_MARGIN, because the container clips off-screen thumbnails.
const SCROLL_ROOT_SELECTOR = ".grid-wrap";
const ON_SCREEN_PRIORITY = 1;
const PRELOAD_PRIORITY = 0;

type Props = {
  thumbs: ThumbnailStore;
  page: PageRef;
  number: number;
  selected: boolean;
  /** Short text under the page number, e.g. a measured angle. */
  note?: string;
  /** Thumbnail width in CSS pixels (the sidebar uses smaller ones). */
  widthPx?: number;
};

/** True when the box is inside its scroll container's visible area right now. */
function isOnScreen(box: HTMLElement | null): boolean {
  const root = box?.closest(SCROLL_ROOT_SELECTOR);
  if (!box || !root) return false;
  const r = box.getBoundingClientRect();
  const v = root.getBoundingClientRect();
  return r.bottom > v.top && r.top < v.bottom;
}

/** Thumbnails are drawn in width steps, so a sidebar being resized does not redraw them all the time. */
const RENDER_STEP_PX = 40;

export function PageThumb({ thumbs, page, number, selected, note, widthPx = THUMB_WIDTH_PX }: Props) {
  const t = useMessages();
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const area = page.crop ?? page;
  const pagePx = page.width * pixelsPerPoint(area, page, Math.ceil(widthPx / RENDER_STEP_PX) * RENDER_STEP_PX);
  const priority = () => (isOnScreen(boxRef.current) ? ON_SCREEN_PRIORITY : PRELOAD_PRIORITY);
  const { url, failed } = usePageImage(thumbs, page, pagePx, visible, priority);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries.some((e) => e.isIntersecting)),
      { root: box.closest(SCROLL_ROOT_SELECTOR), rootMargin: VIEW_MARGIN },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <figure className={`thumb ${selected ? "thumb-selected" : ""}`} aria-label={t.pageLabel(number)}>
      <div ref={boxRef} className="thumb-box">
        <PageImage page={page} url={url} widthPx={widthPx} showCrop />
        {failed && <span className="thumb-error">{t.errorRender}</span>}
      </div>
      <figcaption>
        {number}
        {page.tags && (
          <span className="thumb-tags" aria-hidden>
            {page.tags.map((tag) => <span key={tag} className="tag-dot" style={{ background: TAG_COLORS[tag] }} />)}
          </span>
        )}
        {note && <span className="thumb-note">{note}</span>}
      </figcaption>
    </figure>
  );
}
