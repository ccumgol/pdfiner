// The content eraser and the mosaic: unlike annotations they become part of
// the page. What lies under them (text, covered parts of pictures and line
// art) is removed first, so it cannot be copied or uncovered later; then the
// paper colour or the blurred picture is painted on top.
import * as mupdf from "mupdf";
import type { CropRect } from "../model/crop";
import type { Mark, MosaicMark, PaperMark } from "../model/marks";
import { blur, pixelate } from "../model/pixels";
import { appendContent, apply, fmt as num, pageToPdf } from "./page-content";
import { imageOf, renderArea } from "./page-pixels";

/** Pixels per point of a baked mosaic picture. */
const MOSAIC_PX_PER_PT = 2;

type Baked = PaperMark | MosaicMark;
export const isBaked = (m: Mark): m is Baked => m.kind === "paper" || m.kind === "mosaic";

/** The mosaic picture of `m`, made from the page as it is now. */
function mosaicImage(page: mupdf.PDFPage, m: MosaicMark): { image: mupdf.Image; area: CropRect } {
  const src = renderArea(page, m.rect, MOSAIC_PX_PER_PT);
  const amount = Math.max(1, m.strength * MOSAIC_PX_PER_PT);
  const data = m.effect === "blur" ? blur(src, amount) : pixelate(src, amount);
  return { image: imageOf({ ...src, data }), area: src.area };
}

/** The `cm` operator placing a unit square image on page rect `r`. */
function placeOp(toPdf: mupdf.Matrix, r: CropRect): string {
  const [blx, bly] = apply(toPdf, r.x, r.y + r.height);
  const [brx, bry] = apply(toPdf, r.x + r.width, r.y + r.height);
  const [tlx, tly] = apply(toPdf, r.x, r.y);
  return [brx - blx, bry - bly, tlx - blx, tly - bly, blx, bly].map(num).join(" ") + " cm";
}

/** The page's own XObject dictionary (made when missing). */
function xobjectsOf(doc: mupdf.PDFDocument, i: number): mupdf.PDFObject {
  const pageObj = doc.findPage(i);
  let res = pageObj.get("Resources");
  if (res.isNull()) {
    const inherited = pageObj.getInheritable("Resources");
    res = inherited.isNull() ? doc.newDictionary() : inherited;
    pageObj.put("Resources", res);
  }
  let xobjects = res.get("XObject");
  if (xobjects.isNull()) {
    xobjects = doc.newDictionary();
    res.put("XObject", xobjects);
  }
  return xobjects;
}

/** Removes what lies under `rects` on the page. */
function removeUnder(page: mupdf.PDFPage, rects: readonly CropRect[]): void {
  for (const r of rects) page.createAnnotation("Redact").setRect([r.x, r.y, r.x + r.width, r.y + r.height]);
  page.applyRedactions(
    false,
    mupdf.PDFPage.REDACT_IMAGE_PIXELS,
    mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_COVERED,
    mupdf.PDFPage.REDACT_TEXT_REMOVE,
  );
}

/** Bakes the page's content-eraser and mosaic areas into page `i`. Returns true when any. */
export function bakeAreas(doc: mupdf.PDFDocument, i: number, marks: readonly Mark[]): boolean {
  const baked = marks.filter(isBaked);
  if (baked.length === 0) return false;
  const page = doc.loadPage(i);
  // Pictures are made before anything is removed, from the page as it was.
  const images = baked.map((m) => (m.kind === "mosaic" ? mosaicImage(page, m) : null));
  try {
    removeUnder(page, baked.map((m) => m.rect));
    const toPdf = pageToPdf(doc, i);
    const xobjects = xobjectsOf(doc, i);
    const ops = baked.map((m, k) => {
      if (m.kind === "paper") return `q ${m.color.map(num).join(" ")} rg ${placeOp(toPdf, m.rect)} 0 0 1 1 re f Q`;
      const made = images[k];
      if (!made) return "";
      const name = `PfMosaic${i}_${k}`;
      xobjects.put(name, doc.addImage(made.image));
      return `q ${placeOp(toPdf, made.area)} /${name} Do Q`;
    });
    appendContent(doc, i, ops.join("\n"));
    return true;
  } finally {
    images.forEach((made) => made?.image.destroy());
  }
}
