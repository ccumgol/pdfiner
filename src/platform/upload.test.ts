import { describe, expect, it } from "vitest";
import { UPLOAD_PART_BYTES, toBase64, uploadParts } from "./upload";

const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

describe("toBase64", () => {
  it("encodes bytes like the standard base64", () => {
    expect(toBase64(new Uint8Array([37, 80, 68, 70, 45]))).toBe("JVBERi0=");
    const bytes = new Uint8Array([0, 255, 128, 7]);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });

  it("encodes more bytes than one call to String.fromCharCode takes", () => {
    const bytes = new Uint8Array(200_000).map((_, i) => (i * 7) % 256);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });
});

describe("uploadParts", () => {
  it("cuts bytes into parts that need no base64 padding in between", () => {
    expect(UPLOAD_PART_BYTES % 3).toBe(0);
    const bytes = new Uint8Array(UPLOAD_PART_BYTES * 2 + 5);
    expect(uploadParts(bytes).map((p) => p.length)).toEqual([UPLOAD_PART_BYTES, UPLOAD_PART_BYTES, 5]);
  });

  it("still sends one empty part for no bytes", () => {
    expect(uploadParts(new Uint8Array()).map((p) => p.length)).toEqual([0]);
  });
});
