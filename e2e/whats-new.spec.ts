// The "what's new" window: once after an update, never for someone new.
import { expect, test } from "@playwright/test";

const title = "PDFiner의 새로운 기능";

test("shows the news once after an update from the first version", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("pdfiner.settings")) localStorage.setItem("pdfiner.settings", "{}");
  });
  await page.goto("/");
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
  await expect(dialog).toContainText("내 도구");
  await dialog.getByRole("button", { name: "닫기" }).click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "설정" }).first()).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("says nothing to someone new to the app", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "설정" }).first()).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});
