// Hands page pictures to the system print dialog. The pictures go into a
// container that only shows when printing (see .print-sheets in App.css).
// On Windows and in a browser window.print() returns once the dialog is
// closed, so the pictures are removed right away; on macOS Tauri prints
// through the webview while the call has already returned, so they stay
// until the next print.

let clearSheets: (() => void) | null = null;

function buildSheets(pictures: readonly Uint8Array[], type: string) {
  const urls = pictures.map((bytes) => URL.createObjectURL(new Blob([bytes as BlobPart], { type })));
  const root = document.createElement("div");
  root.className = "print-sheets";
  root.setAttribute("aria-hidden", "true");
  const images = urls.map((url) => {
    const sheet = document.createElement("div");
    sheet.className = "print-sheet";
    const img = document.createElement("img");
    img.src = url;
    img.alt = "";
    sheet.append(img);
    root.append(sheet);
    return img;
  });
  document.body.append(root);
  const clear = () => {
    root.remove();
    for (const url of urls) URL.revokeObjectURL(url);
  };
  return { images, clear };
}

/** Prints one picture per page (PNG unless `type` says otherwise). */
export async function printPictures(pictures: readonly Uint8Array[], type = "image/png"): Promise<void> {
  clearSheets?.();
  clearSheets = null;
  if (pictures.length === 0) return;
  const { images, clear } = buildSheets(pictures, type);
  try {
    await Promise.all(images.map((img) => img.decode()));
    const result: unknown = window.print();
    if (result instanceof Promise) {
      await result;
      clearSheets = clear;
      return;
    }
  } catch (err) {
    clear();
    throw err;
  }
  clear();
}
