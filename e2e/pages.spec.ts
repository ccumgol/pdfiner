import { expect, test } from "@playwright/test";
import { makePdf, makePng, openFiles, pageText, savedPdf, start } from "./helpers";

test.beforeEach(async ({ page }) => start(page));

test("opens a PDF and saves it under a new name", async ({ page }) => {
  await openFiles(page, [makePdf("report.pdf", 3)], 3);
  await expect(page).toHaveTitle(/report\.pdf/);
  const { doc, name } = await savedPdf(page, () => page.getByRole("button", { name: /다른 이름으로 저장/ }).first().click());
  expect(name).toBe("report_edited.pdf");
  expect(doc.countPages()).toBe(3);
  expect(pageText(doc, 2)).toContain("Page 3");
});

test("merges two PDFs into one", async ({ page }) => {
  await openFiles(page, [makePdf("a.pdf", 2, "Alpha"), makePdf("b.pdf", 3, "Beta")], 5);
  const { doc } = await savedPdf(page, () => page.getByRole("button", { name: /다른 이름으로 저장/ }).first().click());
  expect(doc.countPages()).toBe(5);
  expect(pageText(doc, 0)).toContain("Alpha 1");
  expect(pageText(doc, 4)).toContain("Beta 3");
});

test("opens a picture as a page", async ({ page }) => {
  await openFiles(page, [makePng("photo.png", 600, 400)], 1);
  const { doc } = await savedPdf(page, () => page.getByRole("button", { name: /다른 이름으로 저장/ }).first().click());
  expect(doc.countPages()).toBe(1);
  const [, , w, h] = doc.loadPage(0).getBounds();
  expect(w / h).toBeCloseTo(1.5);
});
