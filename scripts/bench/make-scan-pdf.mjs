// M1-7 benchmark input: a large scan-like PDF (one full-page JPEG per page).
// Usage: node scripts/bench/make-scan-pdf.mjs <out.pdf> [pages=300]
import * as mupdf from "mupdf";
import fs from "node:fs";

const out = process.argv[2];
const pageCount = Number(process.argv[3] ?? 300);
if (!out || !Number.isInteger(pageCount) || pageCount < 1) {
  console.error("Usage: node scripts/bench/make-scan-pdf.mjs <out.pdf> [pages]");
  process.exit(1);
}

const DPI = 300;
const PAGE_W = 612; // US Letter in points
const PAGE_H = 792;
const PX_W = Math.round((PAGE_W / 72) * DPI);
const PX_H = Math.round((PAGE_H / 72) * DPI);
const DISTINCT_IMAGES = 6;
const JPEG_QUALITY = 90;
const NOISE_MASK = Number(process.env.NOISE_MASK ?? 3); // grain strength (0..63)
const MAX_OUTPUT_BYTES = 600e6; // refuse to fill the disk by accident

/** Paper-like gray noise with dark "text line" bands, so JPEG stays large. */
function scanJpeg(seed) {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, PX_W, PX_H], false);
  const px = pix.getPixels();
  let s = (seed * 2654435761 + 1) >>> 0 || 1;
  for (let y = 0; y < PX_H; y++) {
    const inLine = y % 60 < 22 && y > 300 && y < PX_H - 300;
    for (let x = 0; x < PX_W; x++) {
      s = (s ^ (s << 13)) >>> 0;
      s = (s ^ (s >>> 17)) >>> 0;
      s = (s ^ (s << 5)) >>> 0;
      const ink = inLine && x > 300 && x < PX_W - 300 && (s & 3) === 0;
      const base = ink ? 60 : 190;
      const i = (y * PX_W + x) * 3;
      px[i] = base + ((s >>> 8) & NOISE_MASK);
      px[i + 1] = base + ((s >>> 14) & NOISE_MASK);
      px[i + 2] = base + ((s >>> 20) & NOISE_MASK);
    }
  }
  const jpeg = pix.asJPEG(JPEG_QUALITY, false);
  pix.destroy();
  return jpeg;
}

const jpegs = Array.from({ length: DISTINCT_IMAGES }, (_, i) => scanJpeg(i));
const avgJpeg = jpegs.reduce((sum, j) => sum + j.length, 0) / jpegs.length;
const estimate = avgJpeg * pageCount;
console.log(`JPEG avg ${(avgJpeg / 1e6).toFixed(2)} MB, estimated ${(estimate / 1e6).toFixed(0)} MB`);
if (estimate > MAX_OUTPUT_BYTES || process.env.DRY_RUN) process.exit(estimate > MAX_OUTPUT_BYTES ? 1 : 0);

// Written by hand (not via mupdf) so a 500MB file never sits in WASM memory.
const fd = fs.openSync(out, "w");
let offset = 0;
const offsets = [];
const write = (data) => {
  const bytes = typeof data === "string" ? Buffer.from(data, "latin1") : data;
  fs.writeSync(fd, bytes);
  offset += bytes.length;
};
const object = (num, body, stream) => {
  offsets[num] = offset;
  write(`${num} 0 obj\n${body}\n`);
  if (stream) {
    write("stream\n");
    write(stream);
    write("\nendstream\n");
  }
  write("endobj\n");
};

write("%PDF-1.7\n%\xB5\xB6\n");
const pageNum = (i) => 3 + i * 3;
object(1, "<</Type/Catalog/Pages 2 0 R>>");
const kids = Array.from({ length: pageCount }, (_, i) => `${pageNum(i)} 0 R`).join(" ");
object(2, `<</Type/Pages/Count ${pageCount}/Kids[${kids}]>>`);
for (let i = 0; i < pageCount; i++) {
  const n = pageNum(i);
  const jpeg = jpegs[i % DISTINCT_IMAGES];
  const content = `q ${PAGE_W} 0 0 ${PAGE_H} 0 0 cm /Im0 Do Q`;
  object(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE_W} ${PAGE_H}]/Resources<</XObject<</Im0 ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`);
  object(n + 1, `<</Type/XObject/Subtype/Image/Width ${PX_W}/Height ${PX_H}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.length}>>`, jpeg);
  object(n + 2, `<</Length ${content.length}>>`, Buffer.from(content, "latin1"));
}
const size = pageNum(pageCount);
const xref = offset;
write(`xref\n0 ${size}\n0000000000 65535 f \n`);
for (let n = 1; n < size; n++) write(`${String(offsets[n]).padStart(10, "0")} 00000 n \n`);
write(`trailer\n<</Size ${size}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
fs.closeSync(fd);
console.log(`wrote ${out}: ${pageCount} pages, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB`);
