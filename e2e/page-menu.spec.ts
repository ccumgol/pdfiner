// Thumbnail sizes, selecting pages by dragging a box, the menu of the right
// mouse button, the properties panel button and the freehand highlighter.
import { expect, test, type Page } from "@playwright/test";
import * as mupdf from "mupdf";
import { expectPageCount, makePdf, openFiles, pageText, saveAs, savedPdf, start, thumbnail } from "./helpers";

const PAGES = 6;

test.beforeEach(async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("doc.pdf", PAGES)], PAGES);
});

const sidebar = (page: Page) => page.locator(".grid-wrap.sidebar");
const selected = (page: Page) => page.locator(".grid-wrap .thumb.thumb-selected");
const picture = (page: Page, n: number) => page.locator(".grid-item").nth(n - 1).locator(".thumb-box");
async function boxOf(page: Page, n: number) {
  const box = await picture(page, n).boundingBox();
  if (!box) throw new Error(`no thumbnail ${n}`);
  return box;
}
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}
const smaller = (page: Page) => page.getByRole("button", { name: "썸네일 작게" });
const menuItem = (page: Page, name: string) => page.getByRole("menuitem", { name, exact: true });
async function choose(page: Page, n: number, ...path: string[]) {
  await picture(page, n).click({ button: "right" });
  for (const name of path) await menuItem(page, name).click();
}
const order = (doc: mupdf.Document) => Array.from({ length: doc.countPages() }, (_, i) => /Page (\d+)/.exec(pageText(doc, i))?.[1]).join("");

test("small thumbnails stand in several columns, left to right and then down", async ({ page }) => {
  const [one, two] = [await boxOf(page, 1), await boxOf(page, 2)];
  expect(two.y).toBeGreaterThan(one.y + one.height);
  for (let i = 0; i < 4; i++) await smaller(page).click();
  await expect.poll(async () => (await boxOf(page, 2)).y).toBe((await boxOf(page, 1)).y);
  const [a, b] = [await boxOf(page, 1), await boxOf(page, 2)];
  expect(b.x).toBeGreaterThan(a.x + a.width);
  const last = await boxOf(page, PAGES);
  expect(last.y).toBeGreaterThan(a.y);
  // Larger again than the sidebar has room for: the sidebar widens.
  for (let i = 0; i < 6; i++) await page.getByRole("button", { name: "썸네일 크게" }).click();
  await expect.poll(async () => (await boxOf(page, 1)).width).toBeGreaterThan(one.width);
});

test("dragging a box beside the thumbnails selects pages, and Shift adds more", async ({ page }) => {
  const root = await sidebar(page).boundingBox();
  if (!root) throw new Error("no sidebar");
  const [one, two] = [await boxOf(page, 1), await boxOf(page, 2)];
  await drag(page, { x: root.x + 4, y: one.y + 10 }, { x: root.x + 8, y: two.y + 20 });
  await expect(selected(page)).toHaveCount(2);
  await expect(page.locator(".marquee")).toHaveCount(0);
  for (let i = 0; i < 4; i++) await smaller(page).click();
  await expect.poll(async () => (await boxOf(page, 2)).y).toBe((await boxOf(page, 1)).y);
  // With Shift the box may start on a picture, and nothing is moved.
  const [from, to] = [await boxOf(page, 5), await boxOf(page, 6)];
  await page.keyboard.down("Shift");
  await drag(page, { x: from.x + 5, y: from.y + 5 }, { x: to.x + 10, y: to.y + 20 });
  await page.keyboard.up("Shift");
  await expect(selected(page)).toHaveCount(4);
  expect(order((await saveAs(page)).doc)).toBe("123456");
});

test("dragging a thumbnail itself still moves the page", async ({ page }) => {
  const [one, two] = [await boxOf(page, 1), await boxOf(page, 2)];
  await drag(page, { x: one.x + 30, y: one.y + 30 }, { x: two.x + 30, y: two.y + two.height - 20 });
  await expect.poll(async () => order((await saveAs(page)).doc)).toBe("213456");
});

test("the right mouse button turns, copies, pastes, moves and deletes pages", async ({ page }) => {
  await choose(page, 2, "페이지 복사");
  await expect(selected(page)).toHaveCount(1);
  await choose(page, 4, "이 뒤에 페이지 붙여넣기");
  await expectPageCount(page, 7);
  await choose(page, 1, "이동", "맨 뒤로");
  await choose(page, 1, "180° 회전");
  await choose(page, 2, "삭제");
  await expectPageCount(page, 6);
  const { doc } = await saveAs(page);
  expect(order(doc)).toBe("242561");
  await expect(page.getByRole("menu")).toHaveCount(0);
});

test("exports or separates pages from the menu, also on the large page", async ({ page }) => {
  await thumbnail(page, 2).click();
  await thumbnail(page, 3).click({ modifiers: ["Shift"] });
  const { doc } = await savedPdf(page, () => choose(page, 3, "내보내기", "PDF 하나로…"));
  expect(order(doc)).toBe("23");
  await expectPageCount(page, PAGES);
  await page.locator(".view-page").first().click({ button: "right" });
  const cut = await savedPdf(page, () => menuItem(page, "별도 파일로 분리…").click());
  expect(cut.doc.countPages()).toBeGreaterThan(0);
  await expectPageCount(page, PAGES - cut.doc.countPages());
});

test("the menu closes with Escape and works with the arrow keys", async ({ page }) => {
  await picture(page, 2).click({ button: "right" });
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(selected(page)).toHaveCount(1);
  await picture(page, 2).click({ button: "right" });
  await expect(menuItem(page, "왼쪽으로 회전")).toBeFocused();
  await menuItem(page, "이동").focus();
  await page.keyboard.press("ArrowRight");
  await expect(menuItem(page, "맨 앞으로")).toBeFocused();
  await page.keyboard.press("Enter");
  expect(order((await saveAs(page)).doc)).toBe("213456");
});

test("the keyboard cuts and pastes pages", async ({ page }) => {
  await thumbnail(page, 1).click();
  await page.keyboard.press("ControlOrMeta+x");
  await expectPageCount(page, PAGES - 1);
  await thumbnail(page, 2).click();
  await page.keyboard.press("ControlOrMeta+v");
  await expectPageCount(page, PAGES);
  expect(order((await saveAs(page)).doc)).toBe("231456");
});

test("the properties panel can be hidden, and commands with options still open", async ({ page }) => {
  const panel = page.locator(".props-panel");
  const button = page.getByRole("button", { name: "속성 패널", exact: true });
  await expect(panel).toBeVisible();
  await button.click();
  await expect(panel).toHaveCount(0);
  await choose(page, 1, "내보내기", "그림으로 내보내기…");
  await expect(page.locator("dialog[open] .pictures-form")).toBeVisible();
  // One page was right-clicked: that page alone, not the whole document.
  await expect(page.locator(".pictures-form input[type=radio]:checked")).toHaveCount(1);
  await expect(page.locator(".pictures-form label", { has: page.locator("input:checked") }).first()).toContainText("선택");
  await page.keyboard.press("Escape");
  await page.reload();
  await openFiles(page, [makePdf("doc.pdf", 2)], 2);
  await expect(panel).toHaveCount(0);
  await button.click();
  await expect(panel).toBeVisible();
});

test("the highlighter draws a stroke in the chosen colour and thickness", async ({ page }) => {
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("button", { name: "형광펜(긋기)", exact: true }).click();
  await page.getByRole("button", { name: "분홍" }).click();
  await page.locator(".annotate-field", { hasText: "굵기" }).locator("select").selectOption("24");
  const surface = await page.locator(".mark-surface").first().boundingBox();
  if (!surface) throw new Error("no page");
  const y = surface.y + 100;
  await drag(page, { x: surface.x + 60, y }, { x: surface.x + 260, y: y + 6 });
  const stroke = page.locator(".crop-page .mark-svg g[stroke-width='24']");
  await expect(stroke).toHaveCount(1);
  await expect(stroke).toHaveCSS("mix-blend-mode", "multiply");
  await page.keyboard.down("Shift");
  await drag(page, { x: surface.x + 60, y: y + 80 }, { x: surface.x + 260, y: y + 86 });
  await page.keyboard.up("Shift");
  await expect(stroke).toHaveCount(2);
  const points = (await stroke.nth(1).locator("polyline").getAttribute("points")) ?? "";
  const ys = points.trim().split(/\s+/).map((p) => p.split(",")[1]);
  expect(new Set(ys).size).toBe(1);
  const { doc } = await saveAs(page);
  const annots = (doc as mupdf.PDFDocument).loadPage(0).getAnnotations();
  expect(annots.length).toBeGreaterThanOrEqual(1);
});
