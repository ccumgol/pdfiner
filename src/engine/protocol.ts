// Message contract between the UI thread and the PDF worker.
import type { PageInfo, RenderedPage } from "./pdf-ops";

export type DocId = number;

export type EngineMethods = {
  open: { params: { bytes: Uint8Array }; result: { docId: DocId; pages: PageInfo[] } };
  close: { params: { docId: DocId }; result: null };
  render: { params: { docId: DocId; index: number; scale: number }; result: RenderedPage };
  save: { params: { docId: DocId }; result: { bytes: Uint8Array } };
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
