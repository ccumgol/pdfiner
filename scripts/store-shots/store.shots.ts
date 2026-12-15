// Microsoft Store screenshots, 1920×1080, in Korean and English. Run with the
// dev server up: `pnpm exec playwright test -c scripts/store-shots`.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test, type Page } from "@playwright/test";
import { makeSamples, type Lang, type Samples } from "./samples";

const ROOT = join(import.meta.dirname, "..", "..");

const L = {
  ko: {
    open: /PDF 열기/, pages: "페이지", annotate: "덧붙이기·주석", crop: "기울기·크롭", grid: "모든 썸네일", thumb: (n: number) => `${n}페이지`,
    detect: "자동 감지", applySkew: "이 페이지에 적용", text: "텍스트 상자", select: "선택", highlight: "형광펜", arrow: "화살표", rect: "사각형",
    split: "나누기…", ranges: /1-3, 5, 8-/, note: "12/14까지 확인 부탁드려요", count: (n: number) => new RegExp(`^${n}페이지 중 \\d+$`),
  },
  en: {
    open: /Open PDF/, pages: "Pages", annotate: "Annotate", crop: "Straighten & Crop", grid: "All Thumbnails", thumb: (n: number) => `Page ${n}`,
    detect: "Detect", applySkew: "Apply to this page", text: "Text box", select: "Select", highlight: "Highlight", arrow: "Arrow", rect: "Rectangle",
    split: "Split…", ranges: /1-3, 5, 8-/, note: "Please confirm by 12/14", count: (n: number) => new RegExp(`^Page \\d+ of ${n}$`),
  },
} as const;

type Labels = (typeof L)[Lang];

async function open(page: Page, t: Labels, files: string[], pages: number): Promise<void> {
  await page.goto("/");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: t.open }).first().click();
  await (await chooser).setFiles(files);
  await page.getByText(t.count(pages)).first().waitFor();
}

/** Moves the pointer off every button (no tooltip), lets drawing settle, saves the picture. */
async function shoot(page: Page, dir: string, name: string): Promise<void> {
  await page.mouse.move(1000, 1075);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

const mode = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const tool = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first().click();

async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(to[0], to[1], { steps: 8 });
  await page.mouse.up();
}

async function scanScene(page: Page, t: Labels, s: Samples, dir: string): Promise<void> {
  await open(page, t, [s.scan], 1);
  await mode(page, t.crop);
  await page.getByRole("button", { name: t.detect, exact: true }).click();
  await page.getByRole("button", { name: t.applySkew, exact: true }).click();
  await page.waitForTimeout(1500);
  await page.locator("select").filter({ has: page.locator("option", { hasText: "Letter" }) }).first().selectOption({ label: "Letter" });
  await shoot(page, dir, "1-straighten-crop");
}

async function pagesScene(page: Page, t: Labels, s: Samples, dir: string): Promise<void> {
  await open(page, t, [s.report, s.quote], 5);
  await page.getByRole("button", { name: t.grid }).first().click();
  // Select the two pages of the second file, as when moving or exporting them.
  await page.getByRole("button", { name: t.thumb(4), exact: true }).last().click();
  await page.getByRole("button", { name: t.thumb(5), exact: true }).last().click({ modifiers: ["Shift"] });
  await shoot(page, dir, "2-merge-pages");
  // The app remembers the view: back to one page at a time for the next scenes.
  await page.getByRole("button", { name: t.grid }).first().click();
}

async function annotateScene(page: Page, t: Labels, s: Samples, dir: string): Promise<void> {
  await open(page, t, [s.report], 3);
  await mode(page, t.annotate);
  const box = await page.locator(".mark-surface").first().boundingBox();
  if (!box) throw new Error("no page on screen");
  const at = (x: number, y: number): [number, number] => [box.x + box.width * x, box.y + box.height * y];
  await tool(page, t.highlight);
  await drag(page, at(0.1, 0.325), at(0.55, 0.36));
  await tool(page, t.rect);
  await drag(page, at(0.66, 0.318), at(0.84, 0.366));
  await tool(page, t.arrow);
  await drag(page, at(0.7, 0.555), at(0.76, 0.375));
  await tool(page, t.text);
  await page.locator(".mark-surface").first().click({ position: { x: box.width * 0.6, y: box.height * 0.57 } });
  await page.locator("textarea.mark-editor").pressSequentially(t.note);
  await page.keyboard.press("Escape");
  // Leave nothing selected, so the marks show as they will be saved.
  await tool(page, t.select);
  await page.locator(".mark-surface").first().click({ position: { x: box.width * 0.5, y: box.height * 0.85 } });
  await shoot(page, dir, "3-annotate");
}

async function splitScene(page: Page, t: Labels, s: Samples, dir: string): Promise<void> {
  await open(page, t, [s.report, s.quote], 5);
  await page.getByRole("button", { name: t.split, exact: true }).first().click();
  await page.getByPlaceholder(t.ranges).fill("1-3, 4-5");
  await shoot(page, dir, "4-split");
}

for (const lang of ["ko", "en"] as const) {
  test.describe(lang, () => {
    test.use({ locale: lang === "ko" ? "ko-KR" : "en-US" });
    test(`store screenshots (${lang})`, async ({ page, browser }) => {
      const dir = join(ROOT, "design", "store", lang);
      mkdirSync(dir, { recursive: true });
      const t = L[lang];
      // Leaving a changed document asks first; say yes so each scene starts fresh.
      page.on("dialog", (dialog) => void dialog.accept());
      const s = await makeSamples(browser, lang, join(dir, "..", ".samples", lang));
      await scanScene(page, t, s, dir);
      await pagesScene(page, t, s, dir);
      await annotateScene(page, t, s, dir);
      await splitScene(page, t, s, dir);
    });
  });
}
