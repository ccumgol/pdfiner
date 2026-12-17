// Hiding annotations on the pages, and choosing whether to print them.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import * as mupdf from "mupdf";
import { makePdf, openFiles, start } from "./helpers";

declare global {
  interface Window {
    /** Dark pixels of the first printed page, one entry per print. */
    printedInk: number[];
  }
}

/** Replaces the system print dialog: counts the dark pixels of the first page handed to it. */
function fakePrint() {
  window.printedInk = [];
  window.print = () => {
    const img = document.querySelector<HTMLImageElement>(".print-sheet img");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!img || !ctx) throw new Error("nothing to print");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) ink++;
    window.printedInk.push(ink);
  };
}

const printButton = (page: Page) => page.locator(".toolbar").getByRole("button", { name: "인쇄…" });
const printed = (page: Page) => page.evaluate(() => window.printedInk);

async function addText(page: Page, text: string) {
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("button", { name: "텍스트 상자" }).click();
  await page.locator(".mark-surface").first().click({ position: { x: 120, y: 200 } });
  await page.locator("textarea.mark-editor").pressSequentially(text);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "페이지", exact: true }).first().click();
}

/** Draws a signature and puts it on the page. */
async function addSignature(page: Page) {
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("button", { name: "서명", exact: true }).click();
  const pad = page.locator("svg.sig-pad");
  const box = await pad.boundingBox();
  if (!box) throw new Error("no signature pad");
  await page.mouse.move(box.x + 40, box.y + 100);
  await page.mouse.down();
  for (const [x, y] of [[120, 30], [180, 110], [260, 40], [360, 90]]) await page.mouse.move(box.x + x, box.y + y, { steps: 5 });
  await page.mouse.up();
  await page.locator("dialog.sig-dialog[open]").getByRole("button", { name: "저장하고 쓰기" }).click();
  await expect(page.locator("dialog.sig-dialog[open]")).toHaveCount(0);
  await page.getByRole("button", { name: "페이지", exact: true }).first().click();
}

const dialog = (page: Page) => page.locator("dialog[open]");

async function printWith(page: Page, choice: { annots: boolean; signed?: boolean }, times: number) {
  await printButton(page).click();
  await dialog(page).getByLabel("일반 주석").setChecked(choice.annots);
  if (choice.signed !== undefined) await dialog(page).getByLabel("서명·스탬프").setChecked(choice.signed);
  await dialog(page).getByRole("button", { name: "인쇄…" }).click();
  await expect.poll(async () => (await printed(page)).length).toBe(times);
}

/** Switches one group in the eye button's box. */
async function toggle(page: Page, group: "일반 주석" | "서명·스탬프") {
  await page.getByRole("button", { name: "주석 보이기·가리기" }).click();
  await page.locator(".annots-popup").getByLabel(group).click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".annots-popup")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(fakePrint);
  await start(page);
  await openFiles(page, [makePdf("doc.pdf", 2)], 2);
});

test("hides annotations and signatures apart, and shows them again", async ({ page }) => {
  await addText(page, "Secret note");
  await addSignature(page);
  const note = page.locator(".page-view .mark-text", { hasText: "Secret note" });
  const ink = page.locator(".page-view .mark-layer polyline, .page-view .mark-layer path");
  await expect(note).toBeVisible();
  const strokes = await ink.count();
  expect(strokes).toBeGreaterThan(0);
  await toggle(page, "일반 주석");
  await expect(page.locator(".mark-text")).toHaveCount(0);
  await expect(ink).toHaveCount(strokes);
  await toggle(page, "서명·스탬프");
  await expect(ink).toHaveCount(0);
  await toggle(page, "일반 주석");
  await expect(note).toBeVisible();
  await expect(ink).toHaveCount(0);
});

test("prints annotations and signatures as chosen, starting from what is shown", async ({ page }) => {
  await addText(page, "Printed note");
  await addSignature(page);
  await printWith(page, { annots: true, signed: true }, 1);
  await printWith(page, { annots: false, signed: true }, 2);
  await printWith(page, { annots: false, signed: false }, 3);
  const [all, signed, plain] = await printed(page);
  expect(plain).toBeGreaterThan(0);
  expect(signed).toBeGreaterThan(plain);
  expect(all).toBeGreaterThan(signed);

  await toggle(page, "일반 주석");
  await printButton(page).click();
  await expect(dialog(page).getByLabel("일반 주석")).not.toBeChecked();
  await expect(dialog(page).getByLabel("서명·스탬프")).toBeChecked();
});

test("saves a copy to send: signature fixed in the page, notes gone, changes locked", async ({ page }) => {
  await addText(page, "Private remark");
  await addSignature(page);
  await page.getByRole("button", { name: "보내기용 PDF로 저장…" }).click();
  await expect(dialog(page).getByLabel("일반 주석도 넣기")).not.toBeChecked();
  const download = page.waitForEvent("download");
  await dialog(page).getByRole("button", { name: "저장…" }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("doc_final.pdf");
  const doc = mupdf.Document.openDocument(await readFile(await saved.path()), "application/pdf").asPDF();
  if (!doc) throw new Error("not a PDF");
  const first = doc.loadPage(0) as mupdf.PDFPage;
  expect(first.getAnnotations()).toHaveLength(0);
  expect(first.toStructuredText("").asText()).not.toContain("Private remark");
  expect([doc.hasPermission("edit"), doc.hasPermission("annotate"), doc.hasPermission("print")]).toEqual([false, false, true]);
  // The window keeps its document with the note still in it.
  await expect(page.locator(".page-view .mark-text", { hasText: "Private remark" })).toBeVisible();
});

test("prints right away when there are no annotations", async ({ page }) => {
  await printButton(page).click();
  await expect.poll(async () => (await printed(page)).length).toBe(1);
});

test("the manual has the support link on a Mac", async ({ page }) => {
  await page.getByRole("button", { name: /도움말|사용 설명서/ }).first().click();
  const mac = await page.evaluate(() => /Mac/.test(navigator.userAgent));
  const link = page.frameLocator(".help-frame").getByRole("link", { name: /Buy Me a Coffee/ });
  await expect(link).toBeVisible({ visible: mac });
});
