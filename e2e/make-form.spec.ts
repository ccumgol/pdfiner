// Drawing form fields, saving them, and filling them in after opening the file.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { makePdf, openFiles, start } from "./helpers";

const bar = (page: Page) => page.locator(".annotate-bar");
async function at(page: Page, fx: number, fy: number) {
  const b = (await page.locator(".crop-page").boundingBox())!;
  return { x: b.x + b.width * fx, y: b.y + b.height * fy };
}

test("drawn fields can be filled in once saved", async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("form.pdf", 1)], 1);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await bar(page).getByRole("button", { name: "입력칸 만들기", exact: true }).click();
  const kind = bar(page).getByLabel("입력칸 종류");

  const a = await at(page, 0.2, 0.3);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 180, a.y + 22, { steps: 4 });
  await page.mouse.up();
  const name = bar(page).getByLabel("이름");
  await expect(name).toHaveValue("글자 칸 1");
  await name.fill("성명");
  await name.press("Enter");

  await kind.selectOption("radio");
  for (const fx of [0.2, 0.35]) {
    const p = await at(page, fx, 0.45);
    await page.mouse.click(p.x, p.y);
  }
  await expect(bar(page).getByLabel("답")).toHaveValue("항목 2");

  await kind.selectOption("choice");
  const c = await at(page, 0.2, 0.55);
  await page.mouse.click(c.x, c.y);
  await bar(page).getByRole("button", { name: "항목…" }).click();
  await page.locator("dialog[open] textarea").fill("서울\n부산");
  await page.locator("dialog[open]").getByRole("button", { name: "확인" }).click();
  await page.getByRole("button", { name: "완료" }).click();

  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "다른 이름으로 저장…" }).click();
  const path = await (await saving).path();

  await page.evaluate(() => window.addEventListener("beforeunload", (e) => e.stopImmediatePropagation(), true));
  await page.goto("/");
  await openFiles(page, [{ name: "saved.pdf", mimeType: "application/pdf", buffer: readFileSync(path) }], 1);
  await page.getByRole("button", { name: "덧붙이기·주석" }).click();
  await page.getByRole("textbox", { name: "성명" }).fill("홍길동");
  await page.getByRole("radio", { name: "질문 1 항목 2" }).check();
  await expect(page.getByRole("radio", { name: "질문 1 항목 1" })).not.toBeChecked();
  await page.getByRole("combobox", { name: "목록 1" }).selectOption("부산");
  await expect(page.getByRole("textbox", { name: "성명" })).toHaveValue("홍길동");
});
