// Picture types the PDF engine cannot read (WebP, HEIC/HEIF from iPhones,
// AVIF) are decoded by the app's web view and handed on as PNG or JPEG.
// macOS reads all of them; Windows' WebView2 reads WebP and AVIF, not HEIC.

const JPEG_QUALITY = 0.92;
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

/** HEIF-family brands (ISO base media "ftyp" box): HEIC, HEIF and AVIF pictures. */
const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1", "avif", "avis"]);

export type ForeignPicture = "webp" | "heif";

/** The picture type when the engine cannot read it, else null. */
export function foreignPicture(bytes: Uint8Array): ForeignPicture | null {
  if (bytes.length < 12) return null;
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  if (ascii(bytes, 4, 8) === "ftyp" && HEIF_BRANDS.has(ascii(bytes, 8, 12))) return "heif";
  return null;
}

export class PictureDecodeError extends Error {}

/** The error text when this computer cannot decode the picture; the status line words it per language. */
export const UNREADABLE_PICTURE = "unreadable-picture";

async function draw(bytes: Uint8Array): Promise<HTMLCanvasElement> {
  // createImageBitmap turns phone photos upright from their orientation tag.
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new PictureDecodeError("No drawing surface for the picture");
    context.drawImage(bitmap, 0, 0);
    return canvas;
  } finally {
    bitmap.close();
  }
}

const encode = (canvas: HTMLCanvasElement, type: string) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new PictureDecodeError("The picture could not be converted"))), type, JPEG_QUALITY),
  );

/**
 * PNG (WebP, which may be transparent) or JPEG (HEIC/AVIF photos) bytes the
 * engine can read, or the bytes unchanged when they need nothing.
 */
export async function readablePicture(bytes: Uint8Array): Promise<Uint8Array> {
  const kind = foreignPicture(bytes);
  if (!kind) return bytes;
  let canvas: HTMLCanvasElement;
  try {
    canvas = await draw(bytes);
  } catch (err) {
    // Windows' web view has no HEIC decoder; the browser's own reason adds nothing for the user.
    throw new PictureDecodeError(UNREADABLE_PICTURE, { cause: err });
  }
  const blob = await encode(canvas, kind === "webp" ? "image/png" : "image/jpeg");
  return new Uint8Array(await blob.arrayBuffer());
}
