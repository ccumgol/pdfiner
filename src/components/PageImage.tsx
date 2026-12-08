// Shows a page image (rendered unrotated, uncropped and not deskewed) as the
// page is displayed: deskewed about the page centre, clipped to its crop and
// turned by its extra rotation, all with CSS, so these edits never need a
// new render. Corners uncovered by the deskew show the white page.
import type { CSSProperties, ReactNode } from "react";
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
  children?: ReactNode;
};

/** CSS pixels per point when `area` (unrotated) is shown `widthPx` wide after rotation. */
export function pixelsPerPoint(area: { width: number; height: number }, page: PageRef, widthPx: number): number {
  return widthPx / rotatedSize(area, page.rotation).width;
}

export function PageImage({ page, url, widthPx, showCrop, className, children }: Props) {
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

  return (
    <div className={className} style={box}>
      <div style={turner}>{url && <img src={url} alt="" draggable={false} style={img} />}</div>
      {children}
    </div>
  );
}
