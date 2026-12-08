import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { makeScanPdf, SCAN_DPI } from "../test/scan-fixtures";
import { detectSkew } from "./deskew-ops";
import { composePdf, openPdf } from "./pdf-ops";
import { scanInfo } from "./resave";

/** The single image XObject on page 0, with its filter names. */
function onlyImage(bytes: Uint8Array) {
  const doc = openPdf(bytes);
  const xobjects = doc.findPage(0).getInheritable("Resources").get("XObject");
  const images: { width: number; bpc: number; filter: string }[] = [];
  xobjects.forEach((x) =>
    images.push({ width: x.get("Width").asNumber(), bpc: x.get("BitsPerComponent").asNumber(), filter: x.get("Filter").toString() }),
  );
  return { doc, images, contents: doc.findPage(0).get("Contents") };
}

describe("scanInfo", () => {
  it.each([
    ["jpeg", "jpeg", true],
    ["bilevel", "bilevel", true],
    ["lossless", "lossless", false],
  ] as const)("recognises a %s scan", (source, kind, gray) => {
    expect(scanInfo(openPdf(makeScanPdf(source, 0)), 0)).toEqual({ kind, dpi: SCAN_DPI, gray });
  });

  it("does not treat a text page as a scan", () => {
    expect(scanInfo(openPdf(makePdf(1)), 0)).toBeNull();
  });
});

describe("compose with resaveImages", () => {
  it.each([
    ["jpeg", 8, ["/DCTDecode"]],
    ["bilevel", 1, ["/CCITTFaxDecode", "/FlateDecode"]], // both lossless
    ["lossless", 8, ["/FlateDecode"]],
  ] as const)("re-saves a deskewed %s scan straight, same DPI and format", (kind, bpc, filters) => {
    const src = openPdf(makeScanPdf(kind, 2));
    const skew = detectSkew(src, 0)!;
    const out = composePdf([{ doc: src, srcIndex: 0, rotation: 0, skew }], { resaveImages: true });
    const { doc, images, contents } = onlyImage(out);
    expect(images).toHaveLength(1);
    expect(images[0].width).toBe(Math.round((612 / 72) * SCAN_DPI));
    expect(images[0].bpc).toBe(bpc);
    expect(filters).toContain(images[0].filter);
    expect(contents.isArray()).toBe(false); // no rotation wrapper left
    expect(Math.abs(detectSkew(doc, 0) ?? 99)).toBeLessThanOrEqual(0.15);
  });

  it("keeps the lossless rotation for pages that are not scans", () => {
    const out = composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: 0, skew: 1 }], { resaveImages: true });
    expect(openPdf(out).findPage(0).get("Contents").isArray()).toBe(true);
  });

  it("leaves undeskewed scan pages untouched", () => {
    const out = composePdf([{ doc: openPdf(makeScanPdf("jpeg", 0)), srcIndex: 0, rotation: 0 }], { resaveImages: true });
    expect(onlyImage(out).contents.isArray()).toBe(false);
  });
});
