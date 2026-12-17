// The question before a window with unsaved changes closes. Only the app
// asks it, so the dialog is put on the page by itself here.
import { expect, test, type Page } from "@playwright/test";
import { expectPageCount, makePdf, openFiles, start, thumbnail } from "./helpers";

type Asker = { ask: () => void; answers: string[] };

/** Mounts the dialog the way the app does: it stays on the page, and the question comes and goes. */
async function mountDialog(page: Page): Promise<void> {
  await page.evaluate(async () => {
    // Built as text so that only the dev server resolves them.
    const load = (path: string) => import(/* @vite-ignore */ path);
    // The very addresses the app uses: another one would load a second React.
    const address = async (file: string, dep: string) => {
      const code = await (await fetch(file)).text();
      const found = code.match(new RegExp(`"(/[^"]*/${dep}\\.js[^"]*)"`));
      if (!found) throw new Error(`${file} does not import ${dep}`);
      return found[1];
    };
    const [react, dom, { UnsavedDialog }] = await Promise.all([
      address("/src/components/UnsavedDialog.tsx", "react").then(load),
      address("/src/main.tsx", "react-dom_client").then(load),
      load("/src/components/UnsavedDialog.tsx"),
    ]);
    // Vite serves these two as CommonJS: everything is on the default export.
    const root = dom.default.createRoot(document.body.appendChild(document.createElement("div")));
    const show = (question: unknown) => root.render(react.default.createElement(UnsavedDialog, { question }));
    const answers: string[] = [];
    const answer = (a: string) => {
      answers.push(a);
      show(null);
    };
    show(null);
    Object.assign(window, { asker: { answers, ask: () => show({ name: "doc.pdf", answer }) } });
  });
}

test("Return saves and Escape cancels, every time: neither loses the work", async ({ page }) => {
  await start(page);
  await mountDialog(page);
  const answers = () => page.evaluate(() => (window as unknown as { asker: Asker }).asker.answers);
  const expected: string[] = [];
  // Escape more than once: a browser may treat a repeated one differently.
  for (const [key, answer] of [["Enter", "save"], ["Escape", "cancel"], ["Escape", "cancel"], ["Escape", "cancel"]]) {
    await page.evaluate(() => (window as unknown as { asker: Asker }).asker.ask());
    await expect(page.locator("dialog[open]")).toContainText("doc.pdf");
    await page.keyboard.press(key);
    expected.push(answer);
    await expect.poll(answers).toEqual(expected);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
});

test("Delete does not reach the pages behind an open dialog", async ({ page }) => {
  await start(page);
  await openFiles(page, [makePdf("doc.pdf", 3)], 3);
  await thumbnail(page, 1).click();
  await mountDialog(page);
  await page.evaluate(() => (window as unknown as { asker: Asker }).asker.ask());
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Delete");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expectPageCount(page, 3);
  // The page was still selected: with the dialog gone the key works again.
  await page.keyboard.press("Delete");
  await expectPageCount(page, 2);
});
