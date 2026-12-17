// Message contract between the UI thread and the PDF worker.
import type { Shown } from "../model/annots-shown";
import type { Mark } from "../model/marks";
import type { OcrLine } from "../model/ocr";
import type { PageLines } from "../model/text-edit";
import type { FieldInfo, FieldValues } from "./form-ops";
import type { PictureFormat } from "./picture-file";
import type { PageInfo, PageRect, RenderedPage, Rotation } from "./pdf-ops";

export type DocId = number;

export type ComposeRef = {
  docId: DocId;
  srcIndex: number;
  rotation: Rotation;
  crop?: PageRect;
  /** Deskew correction in degrees, clockwise. */
  skew?: number;
  /** Added marks (text boxes, shapes, …) in the unrotated page space. */
  marks?: readonly Mark[];
  /** Form values set by the user, by field name. */
  fields?: FieldValues;
  /** Recognized text in the unrotated page space. */
  ocr?: readonly OcrLine[];
  /** Table of contents entries pointing at this page. */
  bookmarks?: readonly { title: string; level: number }[];
  /** Page tags. */
  tags?: readonly string[];
};

/** What opening a file tells the UI besides its pages. */
export type OpenedDoc = {
  docId: DocId;
  pages: PageInfo[];
  /** Form widgets of all pages (empty for most files). */
  fields: FieldInfo[];
  /** The file has an XFA form, which cannot be shown or filled. */
  xfa: boolean;
};

export type EngineMethods = {
  /** Opens a PDF, or a picture (PNG, JPEG, GIF, BMP, TIFF) as a one-page PDF; a protected one fails with needs-password / wrong-password until `password` is right. */
  open: { params: { bytes: Uint8Array; password?: string }; result: OpenedDoc };
  close: { params: { docId: DocId }; result: null };
  render: {
    params: { docId: DocId; index: number; scale: number; rotation?: Rotation; /** Which annotations are drawn (all when absent). */ shown?: Shown };
    result: RenderedPage;
  };
  /** Content bounding box of one page in page space, or null when blank. */
  detectContent: { params: { docId: DocId; index: number; skew?: number }; result: { rect: PageRect | null } };
  /** Deskew correction (degrees, clockwise) for one page shown turned by `rotation`, or null when unsure. */
  detectSkew: { params: { docId: DocId; index: number; rotation?: Rotation }; result: { degrees: number | null } };
  /**
   * A picture of one page for OCR, or `hasText` when the page already has
   * text. `box` is the page area the picture covers (page space).
   */
  ocrPicture: {
    params: { docId: DocId; index: number; dpi: number; skew?: number };
    result: { hasText: true } | { hasText: false; png: Uint8Array; box: [number, number, number, number] };
  };
  /** Text lines the page itself carries (page space); empty for a plain scan. */
  pageText: { params: { docId: DocId; index: number }; result: { lines: OcrLine[] } };
  /** Places of `query` in the page's own text (page space), each with one area per line. */
  search: { params: { docId: DocId; index: number; query: string }; result: { hits: PageRect[][]; hasText: boolean } };
  /** Lines that can be rewritten (M7), and whether the page is a scan. */
  textLines: { params: { docId: DocId; index: number }; result: PageLines };
  /** One page per scanned image (JPEG or PNG), sized by the scan's DPI. */
  imagesToPdf: { params: { images: Uint8Array[]; dpi: number }; result: { bytes: Uint8Array } };
  /** Each page of `indices` as a picture file. */
  pictures: {
    params: { docId: DocId; indices: number[]; dpi: number; format: PictureFormat };
    result: { files: Uint8Array[] };
  };
  /** Builds one PDF per group, from pages of any open documents. */
  compose: {
    params: {
      groups: ComposeRef[][];
      resaveImages?: boolean;
      assets?: Record<string, Uint8Array>;
      flatten?: boolean;
      /** Which annotations go in (all when absent); page edits such as whiteouts stay. */
      shown?: Shown;
      /** Makes copies to send out, which cannot be changed (see ComposeOptions). */
      final?: boolean;
      /** Encrypts every file with this password. */
      password?: string;
    };
    result: { files: Uint8Array[] };
  };
};

export type MethodName = keyof EngineMethods;

export type EngineRequest<M extends MethodName = MethodName> = {
  id: number;
  method: M;
  params: EngineMethods[M]["params"];
};

/** Sent once by the worker after mupdf has loaded and the handler is attached. */
export const READY_MESSAGE = { ready: true } as const;

export type EngineResponse =
  | { id: number; ok: true; result: unknown }
  | { id: number; ok: false; error: { code: string; message: string } };
