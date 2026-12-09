// The rendered picture of the page under the marks. Mosaic and magnifier
// previews draw from it, and the content eraser reads its paper colour.
import { createContext, useContext } from "react";
import type { CropRect } from "../../model/crop";
import type { Rgb } from "../../model/marks";
import { PAPER_STRIP, paperColor } from "../../model/pixels";

export type PagePicture = {
  /** Rendered page (unrotated, uncropped, not deskewed); null until ready. */
  readonly url: string | null;
  /** Page size in points. */
  readonly width: number;
  readonly height: number;
  /** Deskew in degrees, applied about the page centre. */
  readonly skew: number;
};

export const PagePictureContext = createContext<PagePicture | null>(null);
export const usePagePicture = () => useContext(PagePictureContext);

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The page picture could not be read"));
    img.src = url;
  });
}

/**
 * The paper colour around `rect` (page points) on the page picture, read
 * from a thin strip just outside it. The deskew is small and ignored.
 */
export async function readPaperColor(picture: PagePicture, rect: CropRect): Promise<Rgb> {
  if (!picture.url) throw new Error("The page is not shown yet");
  const img = await loadImage(picture.url);
  const scale = img.naturalWidth / picture.width;
  const pad = PAPER_STRIP + 1;
  const x0 = Math.max(0, Math.floor(rect.x * scale) - pad);
  const y0 = Math.max(0, Math.floor(rect.y * scale) - pad);
  const x1 = Math.min(img.naturalWidth, Math.ceil((rect.x + rect.width) * scale) + pad);
  const y1 = Math.min(img.naturalHeight, Math.ceil((rect.y + rect.height) * scale) + pad);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, x1 - x0);
  canvas.height = Math.max(1, y1 - y0);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) throw new Error("Drawing is not available");
  g.drawImage(img, -x0, -y0);
  const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
  const area = { x: rect.x * scale - x0, y: rect.y * scale - y0, width: rect.width * scale, height: rect.height * scale };
  return paperColor({ data, width: canvas.width, height: canvas.height, channels: 4 }, area);
}
