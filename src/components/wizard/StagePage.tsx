// A page shown large on the wizard stage, fitted into the given box. With
// `frame`, the whole page is shown with its crop marked and the outside
// dimmed; a frame that reaches past the scan's edge is shown too, with the
// part beyond the scan in white (as it will be saved). Without `frame`,
// only the cropped result is shown.
import type { CSSProperties, ReactNode } from "react";
import type { ThumbnailStore } from "../../engine/thumbnails";
import { displayCrop, rotatedSize, type CropRect, type Size } from "../../model/crop";
import type { PageRef } from "../../model/pages";
import { PageImage, pixelsPerPoint } from "../PageImage";
import { usePageImage } from "../usePageImage";

const STAGE_PRIORITY = 2; // above thumbnails

type Props = { thumbs: ThumbnailStore; page: PageRef; box: Size; frame: boolean; children?: ReactNode };

/** The display-space area to show: the page, grown to include its frame. */
function shownArea(page: PageRef, frame: CropRect | null): CropRect {
  const size = rotatedSize(page, page.rotation);
  if (!frame) return { x: 0, y: 0, ...size };
  const x = Math.min(0, frame.x);
  const y = Math.min(0, frame.y);
  const right = Math.max(size.width, frame.x + frame.width);
  const bottom = Math.max(size.height, frame.y + frame.height);
  return { x, y, width: right - x, height: bottom - y };
}

/** Scale (CSS px per point) that fits `area` into `box`. */
function fitScale(area: Size, box: Size): number {
  if (area.width <= 0 || area.height <= 0) return 0;
  return Math.max(0, Math.min(box.width / area.width, box.height / area.height));
}

const place = (r: CropRect, origin: CropRect, s: number): CSSProperties => ({
  position: "absolute",
  left: (r.x - origin.x) * s,
  top: (r.y - origin.y) * s,
  width: r.width * s,
  height: r.height * s,
});

export function StagePage({ thumbs, page, box, frame, children }: Props) {
  return frame ? (
    <FramedPage thumbs={thumbs} page={page} box={box}>{children}</FramedPage>
  ) : (
    <CroppedPage thumbs={thumbs} page={page} box={box} />
  );
}

/** The whole page with its frame marked, grown to show a frame past the edge. */
function FramedPage({ thumbs, page, box, children }: Omit<Props, "frame">) {
  const f = page.crop ? displayCrop(page) : null;
  const area = shownArea(page, f);
  const s = fitScale(area, box);
  const display = rotatedSize(page, page.rotation);
  const widthPx = display.width * s;
  const { url } = usePageImage(thumbs, page, page.width * s, widthPx > 0, () => STAGE_PRIORITY);
  return (
    <div style={{ position: "relative", overflow: "hidden", width: area.width * s, height: area.height * s }}>
      {f && <div className="stage-paper" style={place(f, area, s)} />}
      <div style={place({ x: 0, y: 0, ...display }, area, s)}>
        <PageImage page={page} url={url} widthPx={widthPx} showCrop={false} className="crop-page">
          {children}
        </PageImage>
      </div>
      {f && <div className="stage-frame" style={place(f, area, s)} />}
    </div>
  );
}

/** The page as it will be saved: only its crop. */
function CroppedPage({ thumbs, page, box }: { thumbs: ThumbnailStore; page: PageRef; box: Size }) {
  const area = page.crop ?? page;
  const shown = rotatedSize(area, page.rotation);
  const widthPx = shown.width * fitScale(shown, box);
  const s = pixelsPerPoint(area, page, widthPx);
  const { url } = usePageImage(thumbs, page, page.width * s, widthPx > 0, () => STAGE_PRIORITY);
  return <PageImage page={page} url={url} widthPx={widthPx} showCrop className="crop-page" />;
}
