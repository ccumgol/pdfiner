import { describe, expect, it } from "vitest";
import { foreignPicture, readablePicture } from "./decode-picture";

const bytesOf = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)));

describe("foreignPicture", () => {
  it("finds WebP, HEIC and AVIF by their headers", () => {
    expect(foreignPicture(bytesOf("RIFF\0\0\0\0WEBPVP8 "))).toBe("webp");
    expect(foreignPicture(bytesOf("\0\0\0\x18ftypheic\0\0\0\0"))).toBe("heif");
    expect(foreignPicture(bytesOf("\0\0\0\x1cftypavif\0\0\0\0"))).toBe("heif");
  });

  it("leaves PNG, PDF and short data alone", () => {
    expect(foreignPicture(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBeNull();
    expect(foreignPicture(bytesOf("%PDF-1.7 hello"))).toBeNull();
    expect(foreignPicture(bytesOf("RIFF"))).toBeNull();
  });
});

describe("readablePicture", () => {
  it("returns other data unchanged", async () => {
    const pdf = bytesOf("%PDF-1.7 hello");
    expect(await readablePicture(pdf)).toBe(pdf);
  });
});
