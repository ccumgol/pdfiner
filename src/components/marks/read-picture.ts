// Reads a picture chosen by the user (or a saved signature's data URL):
// its bytes for saving, its pixel size for placing, and a data URL.
const ALLOWED = ["image/png", "image/jpeg"];
/** Larger files make the saved PDF heavy for no visible gain on a page. */
const MAX_BYTES = 20 * 1024 * 1024;

export type Picture = {
  readonly bytes: Uint8Array;
  readonly mime: string;
  readonly size: { width: number; height: number };
  readonly dataUrl: string;
};

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("cannot read the picture"));
    reader.readAsDataURL(blob);
  });

/** Decodes a base64 data URL without fetch, which the app's CSP may block. */
function blobFromDataUrl(url: string): Blob {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(url);
  if (!match) throw new Error("not a picture");
  const raw = atob(match[2]);
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: match[1] });
}

export async function readPicture(source: Blob | string): Promise<Picture> {
  const blob = typeof source === "string" ? blobFromDataUrl(source) : source;
  if (!ALLOWED.includes(blob.type)) throw new Error("PNG or JPEG only");
  if (blob.size > MAX_BYTES) throw new Error("the picture is larger than 20 MB");
  const bitmap = await createImageBitmap(blob);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  if (size.width === 0 || size.height === 0) throw new Error("the picture is empty");
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const dataUrl = typeof source === "string" ? source : await toDataUrl(blob);
  return { bytes, mime: blob.type, size, dataUrl };
}
