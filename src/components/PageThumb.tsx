// One page thumbnail. Renders only once it scrolls into view.
import { useEffect, useRef, useState } from "react";
import type { PdfEngine } from "../engine/client";
import type { PageInfo } from "../engine/pdf-ops";
import type { DocId } from "../engine/protocol";
import { useMessages } from "../i18n/context";

const THUMB_WIDTH_PX = 180;
const VIEW_MARGIN = "400px";

type Props = { engine: () => PdfEngine; docId: DocId; page: PageInfo };

export function PageThumb({ engine, docId, page }: Props) {
  const t = useMessages();
  const boxRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setVisible(true),
      { rootMargin: VIEW_MARGIN },
    );
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    const scale = (THUMB_WIDTH_PX * window.devicePixelRatio) / page.width;
    engine()
      .call("render", { docId, index: page.index, scale })
      .then(({ png }) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [visible, engine, docId, page]);

  const aspect = `${page.width} / ${page.height}`;
  return (
    <figure className="thumb">
      <div ref={boxRef} className="thumb-box" style={{ aspectRatio: aspect, width: THUMB_WIDTH_PX }}>
        {url && <img src={url} alt="" draggable={false} />}
        {failed && <span className="thumb-error">{t.errorRender}</span>}
      </div>
      <figcaption>{page.index + 1}</figcaption>
    </figure>
  );
}
