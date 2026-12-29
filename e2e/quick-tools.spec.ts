// The person's own tools, saved signatures and stamps under their buttons,
// and making one from a picture with its background removed.
import { expect, test, type Page } from "@playwright/test";
import * as mupdf from "mupdf";
import { makePdf, openFiles, start, type TestFile } from "./helpers";

async function openAnnotate(page: Page) {
  await start(page);
  await openFiles(page, [makePdf("a.pdf", 1)], 1);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
}

/** A photo of a signature: a dark bar in the middle of a grey sheet. */
function photo(name: string): TestFile {
  const pixmap = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 400, 300], false);
  try {
    pixmap.clear(205);
    const pixels = pixmap.getPixels();
    const stride = pixmap.getStride();
    for (let y = 130; y < 170; y++) for (let x = 100; x < 300; x++) pixels.set([20, 20, 60], y * stride + x * 3);
    return { name, mimeType: "image/png", buffer: Buffer.from(pixmap.asPNG()) };
  } finally {
    pixmap.destroy();
  }
}

const bar = (page: Page) => page.locator(".annotate-bar");
const open = (page: Page) => page.locator("dialog[open]");
const pictures = (page: Page) => page.locator(".crop-page .mark-svg image");
async function onPage(page: Page, fx: number, fy: number) {
  const b = (await page.locator(".crop-page").boundingBox())!;
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}

async function choosePicture(page: Page, button: string, file: TestFile) {
  const chooser = page.waitForEvent("filechooser");
  await open(page).getByRole("button", { name: button }).click();
  await (await chooser).setFiles([file]);
}

async function addStamp(page: Page, name: string) {
  await bar(page).getByRole("button", { name: "스탬프", exact: true }).click();
  await choosePicture(page, "그림 추가…", photo(name));
  await open(page).getByRole("button", { name: "저장만" }).click();
  await open(page).getByRole("button", { name: "닫기" }).click();
  await expect(open(page)).toHaveCount(0);
}

test("a signature from a picture is shown first, its background removed, then kept and used", async ({ page }) => {
  await openAnnotate(page);
  await bar(page).getByRole("button", { name: "서명", exact: true }).click();
  await choosePicture(page, "그림으로 넣기…", photo("sign.png"));
  const preview = open(page).getByAltText("고른 그림");
  await expect(preview).toBeVisible();
  const ratio = () => preview.evaluate((img: HTMLImageElement) => img.naturalWidth / img.naturalHeight);
  await expect.poll(ratio).toBeCloseTo(4 / 3, 1);
  await open(page).getByLabel("배경 제거").check();
  // Only the ink is left: a bar 200 by 40.
  await expect.poll(ratio).toBeCloseTo(5, 1);
  await expect(pictures(page)).toHaveCount(0);
  await open(page).getByRole("button", { name: "저장하고 쓰기" }).click();
  await expect(pictures(page)).toHaveCount(1);
  await expect(open(page)).toHaveCount(0);
});

test("a saved stamp is dragged from the bar to its place", async ({ page }) => {
  await openAnnotate(page);
  await addStamp(page, "seal.png");
  await bar(page).getByRole("button", { name: "스탬프", exact: true }).hover();
  const item = page.locator(".quick-box").getByRole("button", { name: "seal" });
  const from = (await item.boundingBox())!;
  const to = await onPage(page, 0.7, 0.8);
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(page.locator(".carried")).toBeVisible();
  await page.mouse.up();
  await expect(pictures(page)).toHaveCount(1);
  const b = (await pictures(page).boundingBox())!;
  expect(b.x + b.width / 2).toBeCloseTo(to.x, -1);
  expect(b.y + b.height / 2).toBeCloseTo(to.y, -1);
});

test("a saved stamp is clicked, then put down with a click; Escape lets go", async ({ page }) => {
  await openAnnotate(page);
  await addStamp(page, "seal.png");
  const pick = async () => {
    await bar(page).getByRole("button", { name: "스탬프", exact: true }).hover();
    await page.locator(".quick-box").getByRole("button", { name: "seal" }).click();
    await expect(page.locator(".carried")).toBeVisible();
    await expect(page.locator(".quick-box")).toHaveCount(0);
  };
  const to = await onPage(page, 0.3, 0.3);
  await pick();
  await page.keyboard.press("Escape");
  await page.mouse.click(to.x, to.y);
  await expect(pictures(page)).toHaveCount(0);
  await pick();
  await page.mouse.click(to.x, to.y);
  await expect(pictures(page)).toHaveCount(1);
  expect((await pictures(page).boundingBox())!.x).toBeLessThan(to.x);
  await expect(page.locator(".carried")).toHaveCount(0);
});

test("chosen tools stand at the front of the bar, also after a restart", async ({ page }) => {
  await openAnnotate(page);
  const mine = page.getByRole("group", { name: "내 도구" });
  await bar(page).getByRole("button", { name: "내 도구 고르기" }).click();
  await bar(page).getByRole("button", { name: "화살표", exact: true }).click();
  await bar(page).getByRole("button", { name: "형광펜(영역)", exact: true }).click();
  await bar(page).getByRole("button", { name: "내 도구 고르기" }).click();
  await mine.getByRole("button", { name: "화살표", exact: true }).click();
  await expect(mine.getByRole("button", { name: "화살표", exact: true })).toHaveAttribute("aria-pressed", "true");
  await openAnnotate(page);
  await expect(mine.getByRole("button")).toHaveCount(3);

});
