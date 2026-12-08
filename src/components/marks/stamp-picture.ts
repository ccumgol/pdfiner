// Turns a picture file into a stamp: scaled down to a sensible size (so
// many fit in the browser storage) and, if asked, with the white paper
// made see-through.
import { whiteToAlpha } from "../../model/stamps";

const ALLOWED = ["image/png", "image/jpeg"];
const MAX_BYTES = 20 * 1024 * 1024;
/** Longest side kept, in pixels: sharp when printed a few inches wide. */
const MAX_SIDE = 1200;
const JPEG_QUALITY = 0.9;

export type StampPicture = { readonly dataUrl: string; readonly aspect: number };

export async function stampPicture(file: Blob, seeThrough: boolean): Promise<StampPicture> {
  if (!ALLOWED.includes(file.type)) throw new Error("PNG or JPEG only");
  if (file.size > MAX_BYTES) throw new Error("the picture is larger than 20 MB");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width === 0 || bitmap.height === 0) throw new Error("the picture is empty");
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("cannot draw the picture");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    if (seeThrough) {
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      ctx.putImageData(new ImageData(whiteToAlpha(image.data), canvas.width, canvas.height), 0, 0);
    }
    // PNG keeps the see-through parts; a plain photo stays a smaller JPEG.
    const png = seeThrough || file.type === "image/png";
    const dataUrl = png ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    return { dataUrl, aspect: canvas.width / canvas.height };
  } finally {
    bitmap.close();
  }
}
