// Turns the images a scanner wrote (one per page) into a PDF. Each image is
// stored as it came (JPEG stays JPEG) and fills a page whose size follows
// from the scan resolution, so a Letter sheet scanned at 300 dpi is a
// Letter page.
import * as mupdf from "mupdf";
import { PdfOpsError } from "./errors";
import { savePdf } from "./pdf-ops";

const POINTS_PER_INCH = 72;
const MIN_DPI = 50;
const MAX_DPI = 2400;
const IMAGE_NAME = "Im0";

function loadImage(bytes: Uint8Array, index: number): mupdf.Image {
  try {
    return new mupdf.Image(bytes);
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    throw new PdfOpsError("bad-image", `Scanned page ${index + 1} is not a readable image: ${why}`);
  }
}

export function addImagePage(doc: mupdf.PDFDocument, image: mupdf.Image, dpi: number): void {
  const width = (image.getWidth() * POINTS_PER_INCH) / dpi;
  const height = (image.getHeight() * POINTS_PER_INCH) / dpi;
  const resources = { XObject: { [IMAGE_NAME]: doc.addImage(image) } };
  const content = `q ${width} 0 0 ${height} 0 0 cm /${IMAGE_NAME} Do Q`;
  doc.insertPage(-1, doc.addPage([0, 0, width, height], 0, resources, content));
}

export function imagesToPdf(images: Uint8Array[], dpi: number): Uint8Array {
  if (images.length === 0) throw new PdfOpsError("empty-output", "The scan has no pages");
  if (!(dpi >= MIN_DPI && dpi <= MAX_DPI)) throw new PdfOpsError("bad-image", `Unusable scan resolution ${dpi}`);
  const doc = new mupdf.PDFDocument();
  try {
    images.forEach((bytes, i) => {
      const image = loadImage(bytes, i);
      try {
        addImagePage(doc, image, dpi);
      } finally {
        image.destroy();
      }
    });
    return savePdf(doc);
  } finally {
    doc.destroy();
  }
}
