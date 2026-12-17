// Shows a page image (rendered unrotated, uncropped and not deskewed) as the
// page is displayed: deskewed about the page centre, clipped to its crop and
// turned by its extra rotation, all with CSS, so these edits never need a
// new render. Corners uncovered by the deskew show the white page. Marks
// are drawn in a page-space layer inside the same turned box.
import { useContext, type CSSProperties, type ReactNode } from "react";
import { AnnotsShownContext } from "./annots-context";
import { shownMarks } from "../model/annots-shown";
import { MarkView } from "./marks/MarkView";
import { PagePictureContext } from "./marks/page-picture";
import { rotatedSize, type CropRect } from "../model/crop";
import type { PageRef } from "../model/pages";

type Props = {
  page: PageRef;
  url: string | null;
  /** Width of the box on screen, in CSS pixels. */
  widthPx: number;
  /** Show only the crop (thumbnails) or the whole page (crop screen). */
  showCrop: boolean;
  className?: string;
  /** Overlays in display space (crop frame, guides). */
  children?: ReactNode;
  /** Drawn over the marks in page space (points), such as found text. */
  pageOverlay?: ReactNode;
  /** Replaces the read-only marks with an editing layer in page space (points). */
  pageLayer?: ReactNode;
};

/** CSS pixels per point when `area` (unrotated) is shown `widthPx` wide after rotation. */
export function pixelsPerPoint(area: { width: number; height: number }, page: PageRef, widthPx: number): number {
  return widthPx / rotatedSize(area, page.rotation).width;
}

export function PageImage({ page, url, widthPx, showCrop, className, children, pageOverlay, pageLayer }: Props) {
  const groups = useContext(AnnotsShownContext);
  const area: CropRect = (showCrop && page.crop) || { x: 0, y: 0, width: page.width, height: page.height };
  const s = pixelsPerPoint(area, page, widthPx);
  const shown = rotatedSize(area, page.rotation);

  const box: CSSProperties = { position: "relative", width: widthPx, height: shown.height * s };
  const turner: CSSProperties = {
    position: "absolute",
    background: "#fff",
    left: "50%",
    top: "50%",
    width: area.width * s,
    height: area.height * s,
    overflow: "hidden",
    transform: `translate(-50%, -50%) rotate(${page.rotation}deg)`,
  };
  const img: CSSProperties = {
    position: "absolute",
    left: -area.x * s,
    top: -area.y * s,
    width: page.width * s,
    height: page.height * s,
    maxWidth: "none",
    transform: page.skew ? `rotate(${page.skew}deg)` : undefined,
  };

  // One unit is one point; the deskew is not applied: marks are drawn on
  // the straightened page.
  const layer: CSSProperties = {
    position: "absolute",
    left: -area.x * s,
    top: -area.y * s,
    width: page.width,
    height: page.height,
    transform: `scale(${s})`,
    transformOrigin: "0 0",
  };
  const size = { width: page.width, height: page.height };
  const marks = pageLayer ?? (page.marks && <MarkView marks={shownMarks(page.marks, groups)} size={size} />);

  return (
    <div className={className} style={box}>
      <div style={turner}>
        {url && <img src={url} alt="" draggable={false} style={img} />}
        {marks && (
          <div className="mark-layer" style={layer}>
            <PagePictureContext.Provider value={{ url, width: page.width, height: page.height, skew: page.skew ?? 0 }}>
              {marks}
            </PagePictureContext.Provider>
          </div>
        )}
        {pageOverlay && <div className="mark-layer" style={layer}>{pageOverlay}</div>}
      </div>
      {children}
    </div>
  );
}
