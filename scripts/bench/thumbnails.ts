// M1-7 benchmark: open a large PDF and render thumbnails with the real engine code.
// Usage: node scripts/bench/thumbnails.ts <file.pdf>
import fs from "node:fs";
import { getPageInfos, openPdf, renderPage } from "../../src/engine/pdf-ops.ts";

const THUMB_PX = 160 * 2; // THUMB_WIDTH_PX at devicePixelRatio 2
const FIRST_SCREEN = 24; // thumbnails visible right after opening (with margin)

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/bench/thumbnails.ts <file.pdf>");
  process.exit(1);
}

const mb = (n: number) => `${(n / 1e6).toFixed(0)} MB`;
const ms = (t: number) => `${t.toFixed(0)} ms`;

let t = performance.now();
const bytes = new Uint8Array(fs.readFileSync(file));
console.log(`read      ${ms(performance.now() - t)} (${mb(bytes.length)})`);

t = performance.now();
const doc = openPdf(bytes);
const pages = getPageInfos(doc);
console.log(`open      ${ms(performance.now() - t)} (${pages.length} pages)`);

const times: number[] = [];
for (const p of pages) {
  const start = performance.now();
  renderPage(doc, p.index, THUMB_PX / p.width);
  times.push(performance.now() - start);
}
const sorted = [...times].sort((a, b) => a - b);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
console.log(`thumb     avg ${ms(sum(times) / times.length)}, p95 ${ms(sorted[Math.floor(sorted.length * 0.95)])}`);
console.log(`1st screen ${ms(sum(times.slice(0, FIRST_SCREEN)) / 2)} (${FIRST_SCREEN} thumbs, 2 parallel)`);
console.log(`all pages ${ms(sum(times))} (serial)`);
console.log(`memory    rss ${mb(process.memoryUsage().rss)}`);
