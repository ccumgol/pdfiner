import { describe, expect, it } from "vitest";
import { pagesFileName, pdfFileName } from "./page-file-name";

describe("pagesFileName", () => {
  it("names one page", () => {
    expect(pagesFileName("주보", [3])).toBe("주보_p3.pdf");
  });

  it("joins consecutive pages into a range", () => {
    expect(pagesFileName("주보", [5, 3, 4])).toBe("주보_p3-5.pdf");
  });

  it("lists separate pages and ranges", () => {
    expect(pagesFileName("doc", [7, 1, 3, 4, 5])).toBe("doc_p1,3-5,7.pdf");
  });

  it("uses a page count when the list is long", () => {
    const odd = Array.from({ length: 20 }, (_, i) => i * 2 + 1);
    expect(pagesFileName("doc", odd)).toBe("doc_20p.pdf");
  });

  it("ignores repeated pages", () => {
    expect(pagesFileName("doc", [2, 2])).toBe("doc_p2.pdf");
  });
});

describe("pdfFileName", () => {
  it("keeps a PDF's name", () => {
    expect(pdfFileName("계약서.pdf")).toBe("계약서.pdf");
    expect(pdfFileName("Report.PDF")).toBe("Report.PDF");
  });

  it("names a picture's document as a PDF", () => {
    expect(pdfFileName("scan 1.jpeg")).toBe("scan 1.pdf");
    expect(pdfFileName("photo.HEIC")).toBe("photo.pdf");
  });

  it("adds .pdf to a name without an extension", () => {
    expect(pdfFileName("notes")).toBe("notes.pdf");
  });
});
