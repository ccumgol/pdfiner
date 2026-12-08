// One page thumbnail. Renders while near the viewport (images come from the
// ThumbnailStore cache when possible) and shows the extra rotation with CSS,
// so rotating a page never waits for a new render.
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { ThumbnailStore } from "../engine/thumbnails";
import { useMessages } from "../i18n/context";
import { displaySize, type PageRef } from "../model/pages";

export const THUMB_WIDTH_PX = 160;
const VIEW_MARGIN = "800px";
// The grid scrolls inside this element; observing against the viewport would
// ignore VIEW_MARGIN, because the container clips off-screen thumbnails.
const SCROLL_ROOT_SELECTOR = ".grid-wrap";

type Props = {
  thumbs: ThumbnailStore;
  page: PageRef;
  number: number;
  selected: boolean;
};

const ON_SCREEN_PRIORITY = 1;
const PRELOAD_PRIORITY = 0;

/** True when the box is inside its scroll container's visible area right now. */
function isOnScreen(box: HTMLElement | null): boolean {
  const root = box?.closest(SCROLL_ROOT_SELECTOR);
  if (!box || !root) return false;
  const r = box.getBoundingClientRect();
  const v = root.getBoundingClientRect();
  return r.bottom > v.top && r.top < v.bottom;
}

function usePageImage(thumbs: ThumbnailStore, page: PageRef, visible: boolean, box: RefObject<HTMLElement | null>) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const { docId, srcIndex, width } = page;

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const widthPx = Math.round(THUMB_WIDTH_PX * window.devicePixelRatio);
    const priority = isOnScreen(box.current) ? ON_SCREEN_PRIORITY : PRELOAD_PRIORITY;
    const req = thumbs.request(docId, srcIndex, widthPx, width, priority);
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
      setUrl(null); // the cache owns the URL; just stop showing it
    };
  }, [visible, thumbs, docId, srcIndex, width, box]);

  return { url, failed };
}

/** Sizes the unrotated image so that, once rotated, it fills the box. */
function rotatedImageStyle(page: PageRef): CSSProperties {
  const sideways = page.rotation % 180 !== 0;
  const width = sideways ? (THUMB_WIDTH_PX * page.width) / page.height : THUMB_WIDTH_PX;
  return { width, transform: `translate(-50%, -50%) rotate(${page.rotation}deg)` };
}

export function PageThumb({ thumbs, page, number, selected }: Props) {
  const t = useMessages();
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const { url, failed } = usePageImage(thumbs, page, visible, boxRef);
  const size = displaySize(page);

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
      <div
        ref={boxRef}
        className="thumb-box"
        style={{ aspectRatio: `${size.width} / ${size.height}`, width: THUMB_WIDTH_PX }}
      >
        {url && <img src={url} alt="" draggable={false} style={rotatedImageStyle(page)} />}
        {failed && <span className="thumb-error">{t.errorRender}</span>}
      </div>
      <figcaption>{number}</figcaption>
    </figure>
  );
}
