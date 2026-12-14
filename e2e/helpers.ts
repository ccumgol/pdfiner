// Shared steps for the browser E2E tests: test PDFs made in memory, opening
// them through the app's file chooser, and reading what the app saves.
import { readFile } from "node:fs/promises";
import { expect, type Download, type Page } from "@playwright/test";
import * as mupdf from "mupdf";

const LETTER: [number, number, number, number] = [0, 0, 612, 792];

export type TestFile = { name: string; mimeType: string; buffer: Buffer };

/** A PDF with `count` Letter pages, each saying "<label> N". */
export function makePdf(name: string, count: number, label = "Page"): TestFile {
  const doc = new mupdf.PDFDocument();
  try {
    const font = doc.addSimpleFont(new mupdf.Font("Helvetica"));
    for (let i = 0; i < count; i++) {
      const contents = `BT /F1 24 Tf 72 700 Td (${label} ${i + 1}) Tj ET`;
      doc.insertPage(-1, doc.addPage(LETTER, 0, { Font: { F1: font } }, contents));
    }
    const out = doc.saveToBuffer("");
    try {
      return { name, mimeType: "application/pdf", buffer: Buffer.from(out.asUint8Array()) };
    } finally {
      out.destroy();
    }
  } finally {
    doc.destroy();
  }
}

/** A plain PNG picture `width` × `height` pixels. */
export function makePng(name: string, width: number, height: number): TestFile {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, width, height], false);
  try {
    pixmap.clear(200);
    return { name, mimeType: "image/png", buffer: Buffer.from(pixmap.asPNG()) };
  } finally {
    pixmap.destroy();
  }
}

/** Opens the app with nothing loaded. */
export async function start(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: /PDF 열기/ }).first()).toBeVisible();
}

/** Opens files through the app's "Open PDF" button, then waits for `pages` pages. */
export async function openFiles(page: Page, files: TestFile[], pages: number): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /PDF 열기/ }).first().click();
  await (await chooser).setFiles(files);
  await expectPageCount(page, pages);
}

export async function expectPageCount(page: Page, pages: number): Promise<void> {
  await expect(page.getByText(new RegExp(`^${pages}페이지 중 \\d+$`))).toBeVisible();
}

/** The thumbnail of page `n` (1-based) in the sidebar. */
export const thumbnail = (page: Page, n: number) => page.getByRole("button", { name: `${n}페이지`, exact: true });

/** Clicks "Save As" and returns the saved file. */
export const saveAs = (page: Page) => savedPdf(page, () => page.getByRole("button", { name: "다른 이름으로 저장…" }).click());

/** Runs `action`, which saves one file, and returns that file opened with the PDF engine. */
export async function savedPdf(page: Page, action: () => Promise<void>): Promise<{ doc: mupdf.Document; name: string }> {
  const download = page.waitForEvent("download");
  await action();
  return readDownload(await download);
}

export async function readDownload(download: Download): Promise<{ doc: mupdf.Document; name: string }> {
  const path = await download.path();
  const bytes = await readFile(path);
  return { doc: mupdf.Document.openDocument(new Uint8Array(bytes), "application/pdf"), name: download.suggestedFilename() };
}

export const pageText = (doc: mupdf.Document, index: number) => doc.loadPage(index).toStructuredText("preserve-whitespace").asText();
