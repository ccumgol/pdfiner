import { describe, expect, it } from "vitest";
import type { GrayImage } from "./content-bounds";
import { detectTilt } from "./skew-detect";

// About a B5 text block rendered at 150 dpi, as the engine does.
const W = 900;
const H = 1100;

/** A page of text-like lines tilted clockwise by `deg` (y grows downward). */
function tiltedText(deg: number): GrayImage {
  const pixels = new Uint8Array(W * H).fill(255);
  const tan = Math.tan((deg * Math.PI) / 180);
  for (let line = 80; line < H - 80; line += 24) {
    for (let x = 80; x < W - 80; x++) {
      if (x % 9 === 0) continue; // gaps between "words"
      const y0 = Math.round(line + (x - W / 2) * tan);
      for (let t = 0; t < 4; t++) {
        const y = y0 + t;
        if (y >= 0 && y < H) pixels[y * W + x] = 20;
      }
    }
  }
  return { pixels, width: W, height: H };
}

describe("detectTilt", () => {
  it.each([0, 2, -3.5, 0.7])("finds a %d degree tilt within 0.1 degrees", (deg) => {
    const tilt = detectTilt(tiltedText(deg));
    expect(tilt).not.toBeNull();
    expect(Math.abs((tilt ?? 99) - deg)).toBeLessThanOrEqual(0.1);
  });

  it("returns null for a blank page", () => {
    expect(detectTilt({ pixels: new Uint8Array(W * H).fill(255), width: W, height: H })).toBeNull();
  });

  it("only looks inside the given region", () => {
    const img = tiltedText(2);
    // A strong straight border line outside the region must not win.
    for (let x = 0; x < W; x++) for (let y = 0; y < 12; y++) img.pixels[y * W + x] = 0;
    const tilt = detectTilt(img, { x: 60, y: 60, width: W - 120, height: H - 120 });
    expect(Math.abs((tilt ?? 99) - 2)).toBeLessThanOrEqual(0.1);
  });
});
