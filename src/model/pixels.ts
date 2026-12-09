// Pixel work for the mosaic and the content eraser, on plain RGB or RGBA
// buffers (rows top to bottom). Pure, so the engine (saving) and the screen
// (sampling the paper colour) share it.
import type { CropRect } from "./crop";
import type { Rgb } from "./marks";

/** A picture: `channels` bytes per pixel, rows of `width` pixels. */
export type Pixels = { readonly data: Uint8Array | Uint8ClampedArray; readonly width: number; readonly height: number; readonly channels: number };

/** A copy where every `block` x `block` square takes its average colour. */
export function pixelate(src: Pixels, block: number): Uint8Array {
  const { data, width, height, channels } = src;
  const out = new Uint8Array(data.length);
  const size = Math.max(1, Math.round(block));
  for (let by = 0; by < height; by += size) {
    for (let bx = 0; bx < width; bx += size) {
      const x1 = Math.min(width, bx + size);
      const y1 = Math.min(height, by + size);
      const sum = new Array<number>(channels).fill(0);
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) for (let c = 0; c < channels; c++) sum[c] += data[(y * width + x) * channels + c];
      }
      const count = (x1 - bx) * (y1 - by);
      for (let y = by; y < y1; y++) {
        for (let x = bx; x < x1; x++) for (let c = 0; c < channels; c++) out[(y * width + x) * channels + c] = Math.round(sum[c] / count);
      }
    }
  }
  return out;
}

/** One pass of a box blur along rows (`horizontal`) or columns, edges held. */
function boxPass(data: Uint8Array, width: number, height: number, channels: number, radius: number, horizontal: boolean): Uint8Array {
  const out = new Uint8Array(data.length);
  const [lines, len] = horizontal ? [height, width] : [width, height];
  const at = (line: number, i: number) => ((horizontal ? line * width + i : i * width + line) * channels);
  const span = radius * 2 + 1;
  for (let line = 0; line < lines; line++) {
    for (let c = 0; c < channels; c++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += data[at(line, Math.min(len - 1, Math.max(0, k))) + c];
      for (let i = 0; i < len; i++) {
        out[at(line, i) + c] = Math.round(sum / span);
        sum += data[at(line, Math.min(len - 1, i + radius + 1)) + c] - data[at(line, Math.max(0, i - radius)) + c];
      }
    }
  }
  return out;
}

/** A blurred copy: three box blurs, close to a Gaussian of about `radius`. */
export function blur(src: Pixels, radius: number): Uint8Array {
  const r = Math.max(1, Math.round(radius / 1.7));
  let data: Uint8Array = Uint8Array.from(src.data);
  for (let pass = 0; pass < 3; pass++) {
    data = boxPass(data, src.width, src.height, src.channels, r, true);
    data = boxPass(data, src.width, src.height, src.channels, r, false);
  }
  return data;
}

/** How far outside the area the paper colour is read, in pixels. */
export const PAPER_STRIP = 3;

/**
 * The paper colour around `area` (pixels) of `src`: the median of each
 * channel in a thin strip just outside it, so lines of text crossing the
 * edge do not tint it. An area covering the whole picture uses its own rim.
 */
export function paperColor(src: Pixels, area: CropRect): Rgb {
  const x0 = Math.round(area.x);
  const y0 = Math.round(area.y);
  const x1 = Math.round(area.x + area.width);
  const y1 = Math.round(area.y + area.height);
  const inStrip = (x: number, y: number) => {
    const inside = x >= x0 && x < x1 && y >= y0 && y < y1;
    const near = x >= x0 - PAPER_STRIP && x < x1 + PAPER_STRIP && y >= y0 - PAPER_STRIP && y < y1 + PAPER_STRIP;
    return near && !inside;
  };
  const rim = (x: number, y: number) => x - x0 < PAPER_STRIP || x1 - 1 - x < PAPER_STRIP || y - y0 < PAPER_STRIP || y1 - 1 - y < PAPER_STRIP;
  const samples = collect(src, x0 - PAPER_STRIP, y0 - PAPER_STRIP, x1 + PAPER_STRIP, y1 + PAPER_STRIP, inStrip);
  const used = samples[0].length > 0 ? samples : collect(src, x0, y0, x1, y1, rim);
  if (used[0].length === 0) return [1, 1, 1];
  const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1] / 255;
  return [median(used[0]), median(used[1]), median(used[2])];
}

/** RGB samples of the pixels in a box (clipped to the picture) that pass `keep`. */
function collect(src: Pixels, x0: number, y0: number, x1: number, y1: number, keep: (x: number, y: number) => boolean): number[][] {
  const out: number[][] = [[], [], []];
  for (let y = Math.max(0, y0); y < Math.min(src.height, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(src.width, x1); x++) {
      if (!keep(x, y)) continue;
      const i = (y * src.width + x) * src.channels;
      for (let c = 0; c < 3; c++) out[c].push(src.data[i + c]);
    }
  }
  return out;
}
