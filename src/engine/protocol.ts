// Message contract between the UI thread and the PDF worker.
import type { PageInfo, PageRect, RenderedPage, Rotation } from "./pdf-ops";

export type DocId = number;

export type ComposeRef = {
  docId: DocId;
  srcIndex: number;
  rotation: Rotation;
  crop?: PageRect;
  /** Deskew correction in degrees, clockwise. */
  skew?: number;
};

export type EngineMethods = {
  open: { params: { bytes: Uint8Array }; result: { docId: DocId; pages: PageInfo[] } };
  close: { params: { docId: DocId }; result: null };
  render: {
    params: { docId: DocId; index: number; scale: number; rotation?: Rotation };
    result: RenderedPage;
  };
  /** Content bounding box of one page in page space, or null when blank. */
  detectContent: { params: { docId: DocId; index: number; skew?: number }; result: { rect: PageRect | null } };
  /** Deskew correction (degrees, clockwise) for one page shown turned by `rotation`, or null when unsure. */
  detectSkew: { params: { docId: DocId; index: number; rotation?: Rotation }; result: { degrees: number | null } };
  /** Builds one PDF per group, from pages of any open documents. */
  /** One page per scanned image (JPEG or PNG), sized by the scan's DPI. */
  imagesToPdf: { params: { images: Uint8Array[]; dpi: number }; result: { bytes: Uint8Array } };
  compose: { params: { groups: ComposeRef[][]; resaveImages?: boolean }; result: { files: Uint8Array[] } };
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
