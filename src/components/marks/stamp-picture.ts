// Turns a picture file into a signature or stamp: scaled down to a sensible
// size (so many fit in the browser storage) and, if asked, with the paper
// made see-through and the empty edges cut off.
import { inkBounds, paperLevel, whiteToAlpha } from "../../model/stamps";

const ALLOWED = ["image/png", "image/jpeg"];
const MAX_BYTES = 20 * 1024 * 1024;
/** Longest side kept, in pixels: sharp when printed a few inches wide. */
const MAX_SIDE = 1200;
const JPEG_QUALITY = 0.9;

export type StampPicture = { readonly dataUrl: string; readonly aspect: number };
/** `strength` (0 to 100) of removing the background; null keeps it. */
export type Background = number | null;

function newCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("cannot draw the picture");
  return { canvas, ctx };
}

/** The drawing without its paper, cut to the ink. */
function withoutPaper(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, strength: number): HTMLCanvasElement {
  const { width, height } = canvas;
  const { data } = ctx.getImageData(0, 0, width, height);
  const clear = whiteToAlpha(data, paperLevel(data, width, height, strength));
  const box = inkBounds(clear, width, height);
  if (!box) throw new Error("nothing is left of the picture; remove less of the background");
  const cut = newCanvas(box.width, box.height);
  cut.ctx.putImageData(new ImageData(clear, width, height), -box.x, -box.y);
  return cut.canvas;
}

export async function stampPicture(file: Blob, background: Background): Promise<StampPicture> {
  if (!ALLOWED.includes(file.type)) throw new Error("PNG or JPEG only");
  if (file.size > MAX_BYTES) throw new Error("the picture is larger than 20 MB");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width === 0 || bitmap.height === 0) throw new Error("the picture is empty");
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const { canvas, ctx } = newCanvas(bitmap.width * scale, bitmap.height * scale);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const done = background === null ? canvas : withoutPaper(canvas, ctx, background);
    // PNG keeps the see-through parts; a plain photo stays a smaller JPEG.
    const png = background !== null || file.type === "image/png";
    const dataUrl = png ? done.toDataURL("image/png") : done.toDataURL("image/jpeg", JPEG_QUALITY);
    return { dataUrl, aspect: done.width / done.height };
  } finally {
    bitmap.close();
  }
}
