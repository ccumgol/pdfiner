// Errors raised by the PDF operations; `code` travels to the UI unchanged.

export type PdfOpsErrorCode =
  | "not-pdf"
  | "page-out-of-range"
  | "bad-scale"
  | "bad-rotation"
  | "bad-crop"
  | "bad-skew"
  | "empty-output"
  | "bad-image"
  | "needs-password"
  | "wrong-password"
  | "bad-password"
  | "missing-font"
  | "missing-glyph";

export class PdfOpsError extends Error {
  readonly code: PdfOpsErrorCode;

  constructor(code: PdfOpsErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "PdfOpsError";
  }
}
