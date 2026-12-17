// Marks can be resized right after they are made, with their tool still chosen.
import { expect, test, type Page } from "@playwright/test";
import { makePdf, openFiles, start } from "./helpers";

async function openAnnotate(page: Page) {
  await start(page);
  await openFiles(page, [makePdf("a.pdf", 1)], 1);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
}
const tool = (page: Page, name: string) => page.locator(".annotate-bar").getByRole("button", { name, exact: true }).first();
const mark = (page: Page, tag: string) => page.locator(`.crop-page .mark-svg ${tag}`);

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
}
async function centre(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`${selector} is not shown`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function pageAt(page: Page, fx: number, fy: number) {
  const b = await page.locator(".crop-page").boundingBox();
  if (!b) throw new Error("no page");
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}

test("a rectangle is resized at once, and the tool draws the next one", async ({ page }) => {
  await openAnnotate(page);
  await tool(page, "사각형").click();
  const a = await pageAt(page, 0.2, 0.3);
  await drag(page, a, { x: a.x + 60, y: a.y + 40 });
  await expect(tool(page, "사각형")).toHaveAttribute("aria-pressed", "true");
  const before = await mark(page, "rect").boundingBox();
  const se = await centre(page, '[data-handle="se"]');
  await drag(page, se, { x: se.x + 50, y: se.y + 30 });
  await expect(mark(page, "rect")).toHaveCount(1);
  const after = await mark(page, "rect").boundingBox();
  expect(after!.width - before!.width).toBeCloseTo(50, -1);
  const b = await pageAt(page, 0.2, 0.6);
  await drag(page, b, { x: b.x + 60, y: b.y + 40 });
  await expect(mark(page, "rect")).toHaveCount(2);
});

test("a Sign Here flag is sized while placing, by any corner after, and moved", async ({ page }) => {
  await openAnnotate(page);
  await tool(page, "서명 위치").click();
  const a = await pageAt(page, 0.3, 0.3);
  await drag(page, a, { x: a.x + 160, y: a.y + 10 });
  const flag = mark(page, "polygon");
  await expect(flag).toHaveCount(1);
  expect((await flag.boundingBox())!.width).toBeCloseTo(160, -1);
  const nw = await centre(page, '[data-handle="nw"]');
  await drag(page, nw, { x: nw.x + 80, y: nw.y + 20 });
  expect((await flag.boundingBox())!.width).toBeCloseTo(80, -1);
  // Pressing the flag moves it instead of putting a second one on top.
  const middle = await centre(page, ".mark-selection");
  await drag(page, middle, { x: middle.x - 60, y: middle.y + 90 });
  await expect(flag).toHaveCount(1);
  // The next one, clicked, has the size used last.
  const b = await pageAt(page, 0.3, 0.75);
  await page.mouse.click(b.x, b.y);
  await expect(flag).toHaveCount(2);
  expect((await flag.nth(1).boundingBox())!.width).toBeCloseTo(80, -1);
});

test("the end of an arrow is dragged right after drawing it", async ({ page }) => {
  await openAnnotate(page);
  await tool(page, "화살표").click();
  const a = await pageAt(page, 0.3, 0.3);
  await drag(page, a, { x: a.x + 80, y: a.y });
  await drag(page, await centre(page, '[data-handle="to"]'), { x: a.x + 80, y: a.y + 90 });
  await expect(mark(page, "line")).toHaveCount(1);
  expect((await mark(page, "line").boundingBox())!.height).toBeGreaterThan(80);
});

test("pen strokes follow one another without a handle in the way", async ({ page }) => {
  await openAnnotate(page);
  await tool(page, "펜").click();
  const a = await pageAt(page, 0.3, 0.3);
  await drag(page, a, { x: a.x + 30, y: a.y + 30 });
  await drag(page, { x: a.x + 30, y: a.y + 30 }, { x: a.x + 60, y: a.y });
  await expect(mark(page, "polyline")).toHaveCount(2);
});
