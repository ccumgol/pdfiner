import { expect, test } from "@playwright/test";
import * as mupdf from "mupdf";
import { expectPageCount, makePdf, openFiles, pageText, readDownload, saveAs, start, thumbnail } from "./helpers";

test.beforeEach(async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("doc.pdf", 3)], 3);
});

test("rotates one page", async ({ page }) => {
  await thumbnail(page, 2).click();
  await page.getByRole("button", { name: "오른쪽으로 회전" }).click();
  const { doc } = await saveAs(page);
  const [, , w1, h1] = doc.loadPage(0).getBounds();
  const [, , w2, h2] = doc.loadPage(1).getBounds();
  expect(w1).toBeLessThan(h1);
  expect(w2).toBeGreaterThan(h2);
});

test("deletes a page, and undo brings it back", async ({ page }) => {
  await thumbnail(page, 1).click();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await expectPageCount(page, 2);
  const { doc } = await saveAs(page);
  expect(doc.countPages()).toBe(2);
  expect(pageText(doc, 0)).toContain("Page 2");
  await page.getByRole("button", { name: "실행 취소" }).click();
  await expectPageCount(page, 3);
});

test("splits by page ranges into separate files", async ({ page }) => {
  await page.getByRole("button", { name: "나누기…" }).click();
  await page.getByPlaceholder("1-3, 5, 8-").fill("1-2, 3");
  await expect(page.getByText("파일 2개가 만들어집니다")).toBeVisible();
  const downloads: Promise<Awaited<ReturnType<typeof readDownload>>>[] = [];
  page.on("download", (d) => downloads.push(readDownload(d)));
  await page.getByRole("button", { name: /폴더/ }).click();
  await expect.poll(() => downloads.length).toBe(2);
  const files = (await Promise.all(downloads)).sort((a, b) => a.name.localeCompare(b.name));
  expect(files.map((f) => f.doc.countPages())).toEqual([2, 1]);
  expect(files[0].name).toMatch(/^doc/);
});

test("adds a text box that is saved into the page", async ({ page }) => {
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("button", { name: "텍스트 상자" }).click();
  await page.locator(".mark-surface").first().click({ position: { x: 120, y: 200 } });
  const editor = page.locator("textarea.mark-editor");
  await expect(editor).toBeFocused();
  await editor.pressSequentially("Hello E2E");
  await page.keyboard.press("Escape");
  await expect(page.locator(".mark-text", { hasText: "Hello E2E" }).first()).toBeVisible();
  const { doc } = await saveAs(page);
  const annots = (doc as mupdf.PDFDocument).loadPage(0).getAnnotations();
  const texts = annots.map((a) => a.getContents());
  expect([...texts, pageText(doc, 0)].join(" ")).toContain("Hello E2E");
});
