// A page shown large on the wizard stage, fitted into the given box. With
// `frame`, the whole page is shown with its crop marked and the outside
// dimmed; otherwise only the cropped result is shown.
import type { ReactNode } from "react";
import type { ThumbnailStore } from "../../engine/thumbnails";
import { displayCrop, rotatedSize, type Size } from "../../model/crop";
import type { PageRef } from "../../model/pages";
import { PageImage, pixelsPerPoint } from "../PageImage";
import { usePageImage } from "../usePageImage";

const STAGE_PRIORITY = 2; // above thumbnails

type Props = { thumbs: ThumbnailStore; page: PageRef; box: Size; frame: boolean; children?: ReactNode };

/** Width that fits the page (or its crop) into `box`. */
function fitWidth(page: PageRef, showCrop: boolean, box: Size): number {
  const area = showCrop && page.crop ? page.crop : page;
  const shown = rotatedSize(area, page.rotation);
  return Math.max(0, Math.min(box.width, (box.height * shown.width) / shown.height));
}

export function StagePage({ thumbs, page, box, frame, children }: Props) {
  const showCrop = !frame;
  const widthPx = fitWidth(page, showCrop, box);
  const area = showCrop && page.crop ? page.crop : page;
  const s = pixelsPerPoint(area, page, widthPx);
  const { url } = usePageImage(thumbs, page, page.width * s, widthPx > 0, () => STAGE_PRIORITY);
  const f = displayCrop(page);
  return (
    <PageImage page={page} url={url} widthPx={widthPx} showCrop={showCrop} className="crop-page">
      {frame && page.crop && (
        <div className="stage-frame" style={{ left: f.x * s, top: f.y * s, width: f.width * s, height: f.height * s }} />
      )}
      {children}
    </PageImage>
  );
}
