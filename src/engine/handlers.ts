// Request handlers for the PDF worker. Kept apart from worker.ts so tests can
// call them directly without a real Worker.
import type * as mupdf from "mupdf";
import { detectSkew } from "./deskew-ops";
import { hasXfa, readFields } from "./form-ops";
import { imagesToPdf } from "./scan-to-pdf";
import { isPictureBytes, pagePicture, pictureToPdf } from "./picture-file";
import { ocrPicture, pageHasText } from "./ocr-picture";
import { composePdf, detectContent, getPageInfos, isPdfBytes, openPdf, PdfOpsError, renderPage } from "./pdf-ops";
import type { DocId, EngineMethods, MethodName } from "./protocol";
import { pageLines } from "./text-edit-ops";
import { pageTextLines, searchPage } from "./text-ops";

export class EngineState {
  private readonly docs = new Map<DocId, mupdf.PDFDocument>();
  private nextId = 1;

  add(doc: mupdf.PDFDocument): DocId {
    const id = this.nextId++;
    this.docs.set(id, doc);
    return id;
  }

  get(id: DocId): mupdf.PDFDocument {
    const doc = this.docs.get(id);
    if (!doc) throw new PdfOpsError("not-pdf", `Unknown document ${id}`);
    return doc;
  }

  remove(id: DocId): void {
    this.docs.get(id)?.destroy();
    this.docs.delete(id);
  }
}

type Handlers = {
  [M in MethodName]: (
    state: EngineState,
    params: EngineMethods[M]["params"],
  ) => EngineMethods[M]["result"];
};

export const handlers: Handlers = {
  open(state, { bytes, password }) {
    const pdf = !isPdfBytes(bytes) && isPictureBytes(bytes) ? pictureToPdf(bytes) : bytes;
    const doc = openPdf(pdf, password);
    return { docId: state.add(doc), pages: getPageInfos(doc), fields: readFields(doc), xfa: hasXfa(doc) };
  },
  close(state, { docId }) {
    state.remove(docId);
    return null;
  },
  render(state, { docId, index, scale, rotation = 0, shown }) {
    return renderPage(state.get(docId), index, scale, rotation, shown);
  },
  detectContent(state, { docId, index, skew }) {
    return { rect: detectContent(state.get(docId), index, skew) };
  },
  detectSkew(state, { docId, index, rotation }) {
    return { degrees: detectSkew(state.get(docId), index, rotation) };
  },
  ocrPicture(state, { docId, index, dpi, skew }) {
    const doc = state.get(docId);
    if (pageHasText(doc, index)) return { hasText: true };
    return { hasText: false, ...ocrPicture(doc, index, dpi, skew) };
  },
  pageText(state, { docId, index }) {
    return { lines: pageTextLines(state.get(docId), index) };
  },
  search(state, { docId, index, query }) {
    return searchPage(state.get(docId), index, query);
  },
  textLines(state, { docId, index }) {
    return pageLines(state.get(docId), index);
  },
  imagesToPdf(_state, { images, dpi }) {
    return { bytes: imagesToPdf(images, dpi) };
  },
  pictures(state, { docId, indices, dpi, format }) {
    const doc = state.get(docId);
    return { files: indices.map((i) => pagePicture(doc, i, dpi, format)) };
  },
  compose(state, { groups, resaveImages, assets, flatten, shown, final, password }) {
    const files = groups.map((group) =>
      composePdf(
        group.map(({ docId, srcIndex, ...edits }) => ({ doc: state.get(docId), srcIndex, ...edits })),
        { resaveImages, assets, flatten, shown, final, password },
      ),
    );
    return { files };
  },
};

export function errorInfo(err: unknown): { code: string; message: string } {
  if (err instanceof PdfOpsError) return { code: err.code, message: err.message };
  if (err instanceof Error) return { code: "internal", message: err.message };
  return { code: "internal", message: String(err) };
}
