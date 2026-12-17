// Zooming with Cmd/Ctrl and the wheel, and the sidebar width on the tool screens.
import { expect, test, type Page } from "@playwright/test";
import { makePdf, openFiles, start } from "./helpers";

const MOD = process.platform === "darwin" ? "Meta" : "Control";

async function wheelWithMod(page: Page, deltaY: number) {
  await page.keyboard.down(MOD);
  await page.mouse.wheel(0, deltaY);
  await page.keyboard.up(MOD);
}

const boxOf = async (page: Page, selector: string) => {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} is not shown`);
  return box;
};

test("Cmd/Ctrl and the wheel zoom the pages, keeping the spot under the pointer", async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("a.pdf", 3)], 3);
  const before = await boxOf(page, ".view-page");
  const at = { x: before.x + before.width * 0.6, y: before.y + before.height * 0.7 };
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 5; i++) await wheelWithMod(page, -100);
  await expect.poll(async () => (await boxOf(page, ".view-page")).width).toBeGreaterThan(before.width * 2);
  const after = await boxOf(page, ".view-page");
  expect(Math.abs(after.y + after.height * 0.7 - at.y)).toBeLessThan(4);
  // Without the key the wheel only scrolls.
  await page.mouse.wheel(0, 50);
  await page.waitForTimeout(200);
  expect((await boxOf(page, ".view-page")).width).toBe(after.width);
});

test("the annotate screen zooms too, and marks land where the pointer is", async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("a.pdf", 1)], 1);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  const before = await boxOf(page, ".crop-page");
  const at = { x: before.x + before.width * 0.5, y: before.y + before.height * 0.4 };
  await page.mouse.move(at.x, at.y);
  for (let i = 0; i < 4; i++) await wheelWithMod(page, -100);
  await expect.poll(async () => (await boxOf(page, ".crop-page")).width).toBeGreaterThan(before.width * 1.8);
  await page.getByRole("button", { name: "사각형", exact: true }).click();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 80, at.y + 60, { steps: 4 });
  await page.mouse.up();
  const mark = await boxOf(page, ".crop-page .mark-svg rect");
  expect(Math.abs(mark.x - at.x)).toBeLessThan(4);
  expect(Math.abs(mark.width - 80)).toBeLessThan(6);
});

test("the sidebar of the annotate screen can be made wider, and the page view follows", async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("a.pdf", 2)], 2);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  const panel = await boxOf(page, ".tool-pages");
  const grip = await boxOf(page, ".tool-pages .panel-resizer");
  await page.mouse.move(grip.x + 3, grip.y + 200);
  await page.mouse.down();
  await page.mouse.move(grip.x + 103, grip.y + 200, { steps: 5 });
  await page.mouse.up();
  expect((await boxOf(page, ".tool-pages")).width).toBeCloseTo(panel.width + 100, 0);
  await page.getByRole("button", { name: "페이지", exact: true }).first().click();
  expect((await boxOf(page, ".side-bar")).width).toBeCloseTo(panel.width + 100, 0);
});
