// Test input for cropping: a "duplex flatbed scan" of a B5 book on Letter
// paper. Odd pages have the B5 content near the left edge, even pages near
// the right edge (mirrored), with a dark scanner border on the open side.
// With a tilt, each page's content is turned by up to that many degrees
// (varying per page, alternating direction), like a sheet placed askew.
// Usage: node scripts/bench/make-duplex-scan.mjs <out.pdf> [pages=6] [tilt=0]
import * as mupdf from "mupdf";
import fs from "node:fs";

const out = process.argv[2];
const pageCount = Number(process.argv[3] ?? 6);
const maxTilt = Number(process.argv[4] ?? 0);
if (!out || !Number.isInteger(pageCount) || pageCount < 1 || !(Math.abs(maxTilt) <= 10)) {
  console.error("Usage: node scripts/bench/make-duplex-scan.mjs <out.pdf> [pages] [tilt degrees, up to 10]");
  process.exit(1);
}

const MM = 72 / 25.4;
const PAGE_W = 612;
const PAGE_H = 792;
const B5_W = 182 * MM;
const B5_H = 257 * MM;
const GUTTER = 12; // distance of the B5 page from the scanner edge
const TOP = 20;
const BORDER = 10; // dark lid strip
const TEXT_MARGIN = 50;

/** Tilt of page n in degrees: varies per page and alternates direction. */
function tiltOf(n) {
  return maxTilt * (n % 2 === 1 ? 1 : -1) * (0.4 + ((n * 3) % 7) / 10);
}

/** Wraps content in a rotation by `deg` (counter-clockwise in PDF space) about the page centre. */
function tilted(ops, deg) {
  if (deg === 0) return ops;
  const r = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(r), Math.sin(r)];
  const [cx, cy] = [PAGE_W / 2, PAGE_H / 2];
  const tx = cx - c * cx + s * cy;
  const ty = cy - s * cx - c * cy;
  return `q ${[c, s, -s, c, tx, ty].map((v) => v.toFixed(6)).join(" ")} cm\n${ops}\nQ`;
}

/** Content stream for one page: border strip, page frame line, heading, text lines. */
function content(n) {
  const odd = n % 2 === 1;
  const left = odd ? GUTTER : PAGE_W - GUTTER - B5_W;
  const bottom = PAGE_H - TOP - B5_H; // PDF y grows upward
  const ops = [];
  const borderX = odd ? PAGE_W - BORDER : 0;
  ops.push(`0.1 g ${borderX} 0 ${BORDER} ${PAGE_H} re f`);
  ops.push(`0.2 g BT /F1 22 Tf ${left + TEXT_MARGIN} ${bottom + B5_H - 70} Td (Page ${n}) Tj ET`);
  for (let y = bottom + B5_H - 110; y > bottom + TEXT_MARGIN; y -= 16) {
    const w = B5_W - 2 * TEXT_MARGIN - ((y * 7) % 60);
    ops.push(`0.25 g ${left + TEXT_MARGIN} ${y} ${w} 6 re f`);
  }
  return tilted(ops.join("\n"), tiltOf(n));
}

const doc = new mupdf.PDFDocument();
const font = doc.addSimpleFont(new mupdf.Font("Helvetica"));
for (let n = 1; n <= pageCount; n++) {
  doc.insertPage(-1, doc.addPage([0, 0, PAGE_W, PAGE_H], 0, { Font: { F1: font } }, content(n)));
}
const buf = doc.saveToBuffer("compress");
fs.writeFileSync(out, buf.asUint8Array());
console.log(`wrote ${out}: ${pageCount} pages`);
