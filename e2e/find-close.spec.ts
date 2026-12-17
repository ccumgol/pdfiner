// Finding text, text filled into the page, and the warning before unsaved
// changes are lost (the browser's own one; the app's dialog needs the app).
import { expect, test, type Page } from "@playwright/test";
import { makePdf, openFiles, pageText, saveAs, savedPdf, start } from "./helpers";

async function addText(page: Page, text: string, filled: boolean) {
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("button", { name: "텍스트 상자" }).click();
  if (filled) await page.getByLabel("문서에 채운 글자").check();
  await page.locator(".mark-surface").first().click({ position: { x: 120, y: filled ? 200 : 300 } });
  await page.locator("textarea.mark-editor").pressSequentially(text);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "페이지", exact: true }).first().click();
}

/** True when leaving the page asks first. */
async function asksBeforeLeaving(page: Page): Promise<boolean> {
  return page.evaluate(() => !window.dispatchEvent(new Event("beforeunload", { cancelable: true })));
}

test.beforeEach(async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("doc.pdf", 3)], 3);
});

test("finds page text and typed text, and goes from one to the next", async ({ page }) => {
  await addText(page, "Page of notes", false);
  await page.keyboard.press("ControlOrMeta+f");
  const bar = page.getByRole("search");
  await bar.getByRole("textbox").fill("page");
  await expect(bar.getByRole("status")).toHaveText("4곳 중 1");
  await expect(page.locator(".find-hit")).not.toHaveCount(0);
  for (const n of [2, 3, 4, 1]) {
    await page.keyboard.press("Enter");
    await expect(bar.getByRole("status")).toHaveText(`4곳 중 ${n}`);
    await expect(page.locator(".find-hit.active")).toBeInViewport();
  }
  await bar.getByRole("textbox").fill("page 3");
  await expect(bar.getByRole("status")).toHaveText("1곳 중 1");
  await expect(page.getByText("3페이지 중 3", { exact: true })).toBeVisible();
  await bar.getByRole("textbox").fill("zebra");
  await expect(bar.getByRole("status")).toHaveText("없음");
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(page.locator(".find-hit")).toHaveCount(0);
});

test("text filled into the page goes into the copy to send, a remark does not", async ({ page }) => {
  await addText(page, "Hong Gildong", true);
  await addText(page, "Check this", false);
  await page.getByRole("button", { name: "보내기용 PDF로 저장…" }).click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("note")).toContainText("Check this");
  await expect(dialog.getByRole("note")).not.toContainText("Hong Gildong");
  const { doc } = await savedPdf(page, () => dialog.getByRole("button", { name: "저장…" }).click());
  expect(pageText(doc, 0)).toContain("Hong Gildong");
  expect(pageText(doc, 0)).not.toContain("Check this");
  // That copy is not this document's own file: its changes are still unsaved.
  expect(await asksBeforeLeaving(page)).toBe(true);
});

test("asks before leaving only while there are unsaved changes", async ({ page }) => {
  expect(await asksBeforeLeaving(page)).toBe(false);
  await page.getByRole("button", { name: "1페이지", exact: true }).click();
  await page.keyboard.press("Delete");
  await expect.poll(() => asksBeforeLeaving(page)).toBe(true);
  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(() => asksBeforeLeaving(page)).toBe(false);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect.poll(() => asksBeforeLeaving(page)).toBe(true);
  await saveAs(page);
  await expect.poll(() => asksBeforeLeaving(page)).toBe(false);
});
