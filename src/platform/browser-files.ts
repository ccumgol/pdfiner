// Browser stand-ins for the Tauri file commands. Used when the UI runs in a
// plain browser (development and browser-based E2E tests): files come from a
// file picker or drag-and-drop, and saving downloads the PDF.
import type { DropPoint, OpenedFile, SaveTarget } from "./files";

/** PDFs and the pictures that open as pages (as in the app). */
const OPENABLE = /\.(pdf|png|jpe?g|gif|bmp|tiff?|webp|heic|heif|avif)$/i;

const files = new Map<number, File>();
let nextId = 1;

function register(list: Iterable<File>): OpenedFile[] {
  return [...list]
    .filter((f) => OPENABLE.test(f.name))
    .map((file) => {
      const id = nextId++;
      files.set(id, file);
      return { id, name: file.name, path: file.name };
    });
}

export function openPdfDialog(): Promise<OpenedFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,.pdf,image/png,image/jpeg,image/gif,image/bmp,image/tiff,.tif,.tiff,image/webp,.webp,image/heic,.heic,.heif,image/avif,.avif";
    input.multiple = true;
    input.onchange = () => resolve(register(input.files ?? []));
    input.oncancel = () => resolve([]);
    input.click();
  });
}

export async function readOpened(id: number): Promise<Uint8Array> {
  const file = files.get(id);
  if (!file) throw new Error(`unknown file id ${id}`);
  return new Uint8Array(await file.arrayBuffer());
}

function download(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const savedName = (id: number, suffix: string) =>
  (files.get(id)?.name ?? "document.pdf").replace(/(\.(pdf|png|jpe?g|gif|bmp|tiff?|webp|heic|heif|avif))?$/i, `${suffix}.pdf`);

export async function pickSaveTarget(sourceId: number, finalCopy = false): Promise<SaveTarget | null> {
  return { id: sourceId, path: savedName(sourceId, finalCopy ? "_final" : "_edited") };
}

export const overwriteTarget = (sourceId: number) => pickSaveTarget(sourceId);

export async function writePdf(target: SaveTarget, bytes: Uint8Array): Promise<void> {
  download(target.path, bytes);
}

export async function pickOutputFolder(sourceId: number): Promise<SaveTarget | null> {
  return { id: sourceId, path: "Downloads" };
}

export async function writePdfInFolder(_folder: SaveTarget, fileName: string, bytes: Uint8Array): Promise<string> {
  download(fileName, bytes);
  return fileName;
}

export async function writePictureInFolder(_folder: SaveTarget, fileName: string, bytes: Uint8Array): Promise<string> {
  download(fileName, bytes);
  return fileName;
}

export async function onPdfDropped(handler: (files: OpenedFile[], at: DropPoint) => void): Promise<() => void> {
  const over = (e: DragEvent) => e.preventDefault();
  const drop = (e: DragEvent) => {
    e.preventDefault();
    const opened = register(e.dataTransfer?.files ?? []);
    if (opened.length > 0) handler(opened, { x: e.clientX, y: e.clientY });
  };
  window.addEventListener("dragover", over);
  window.addEventListener("drop", drop);
  return () => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("drop", drop);
  };
}

export async function onFileDragOver(handler: (at: DropPoint | null) => void): Promise<() => void> {
  const over = (e: DragEvent) => handler({ x: e.clientX, y: e.clientY });
  const end = () => handler(null);
  window.addEventListener("dragover", over);
  window.addEventListener("dragleave", end);
  window.addEventListener("drop", end);
  return () => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("dragleave", end);
    window.removeEventListener("drop", end);
  };
}

export async function confirmDialog(message: string): Promise<boolean> {
  return window.confirm(message);
}

export async function chooseDialog(message: string): Promise<boolean> {
  return window.confirm(message);
}

const noGoogleFonts = (..._args: unknown[]) => Promise.reject(new Error("Google Fonts work in the PDFiner app, not in a browser"));
export const googleFontsList = noGoogleFonts;
export const googleFontFile = noGoogleFonts;

/** A downloaded file cannot be opened again from the page, so the window keeps its file. */
export async function keepSaved(): Promise<OpenedFile | null> {
  return null;
}

export async function keepPdf(bytes: Uint8Array, fileName: string): Promise<OpenedFile> {
  return register([new File([bytes as BlobPart], fileName, { type: "application/pdf" })])[0];
}
