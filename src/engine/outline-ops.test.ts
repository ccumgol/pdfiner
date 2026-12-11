import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { composePdf, getPageInfos, openPdf } from "./pdf-ops";

describe("table of contents and page tags in the file", () => {
  it("writes nested bookmarks and reads them back on their pages", () => {
    const doc = openPdf(makePdf(3));
    const bytes = composePdf([
      { doc, srcIndex: 0, rotation: 0, bookmarks: [{ title: "1장", level: 0 }] },
      { doc, srcIndex: 1, rotation: 0, bookmarks: [{ title: "1.1 시작", level: 1 }, { title: "1.2", level: 1 }] },
      { doc, srcIndex: 2, rotation: 0, bookmarks: [{ title: "2장", level: 0 }] },
    ]);
    const saved = openPdf(bytes);
    const outline = saved.loadOutline() ?? [];
    expect(outline.map((o) => o.title)).toEqual(["1장", "2장"]);
    expect(outline[0].down?.map((o) => o.title)).toEqual(["1.1 시작", "1.2"]);
    const infos = getPageInfos(saved);
    expect(infos[1].bookmarks).toEqual([{ title: "1.1 시작", level: 1 }, { title: "1.2", level: 1 }]);
    expect(infos[2].bookmarks).toEqual([{ title: "2장", level: 0 }]);
  });

  it("follows the pages: a moved page takes its bookmark along", () => {
    const doc = openPdf(makePdf(2));
    const bytes = composePdf([
      { doc, srcIndex: 1, rotation: 0, bookmarks: [{ title: "B", level: 0 }] },
      { doc, srcIndex: 0, rotation: 0, bookmarks: [{ title: "A", level: 0 }] },
    ]);
    expect(getPageInfos(openPdf(bytes)).map((p) => p.bookmarks?.[0].title)).toEqual(["B", "A"]);
  });

  it("keeps page tags and drops tags that were taken off", () => {
    const doc = openPdf(makePdf(2));
    const tagged = openPdf(composePdf([
      { doc, srcIndex: 0, rotation: 0, tags: ["red", "blue"] },
      { doc, srcIndex: 1, rotation: 0 },
    ]));
    expect(getPageInfos(tagged).map((p) => p.tags)).toEqual([["red", "blue"], undefined]);
    const cleared = openPdf(composePdf([{ doc: tagged, srcIndex: 0, rotation: 0 }]));
    expect(getPageInfos(cleared)[0].tags).toBeUndefined();
  });

  it("writes no outline when there are no bookmarks", () => {
    const doc = openPdf(makePdf(1));
    expect(openPdf(composePdf([{ doc, srcIndex: 0, rotation: 0 }])).loadOutline() ?? []).toEqual([]);
  });
});
