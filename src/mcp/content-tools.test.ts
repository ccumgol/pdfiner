import { describe, expect, it } from "vitest";
import { fake } from "./tools.test-kit";
import { runTool } from "./tools";

describe("MCP content tools", () => {
  it("reads page text, own or recognized", async () => {
    const w = fake(2);
    await runTool(w.ctx, "run_ocr", {});
    const out = (await runTool(w.ctx, "get_page_text", {})) as { pages: { page: number; source: string; text: string }[] };
    expect(out.pages.map((p) => [p.page, p.source, p.text])).toEqual([
      [1, "text", "Total due: $40"],
      [2, "recognized", "scanned words"],
    ]);
  });

  it("finds text without caring about case", async () => {
    const w = fake(2);
    const out = (await runTool(w.ctx, "find_text", { query: "TOTAL" })) as { matches: { page: number; x: number }[] };
    expect(out.matches).toEqual([{ page: 1, line: "Total due: $40", x: 72, y: 100, width: 150, height: 14 }]);
  });

  it("sends nothing from pages unless the user allowed it", async () => {
    const w = fake(2, { content: false });
    for (const tool of ["get_page_text", "find_text", "render_page", "get_form_fields", "list_marks"]) {
      await expect(runTool(w.ctx, tool, { query: "x", page: 1 })).rejects.toThrow("has not allowed");
    }
    await expect(runTool(w.ctx, "run_ocr", {})).resolves.toMatchObject({ recognizedPages: 1, alreadyHadText: [1] });
  });

  it("returns a page picture with its scale", async () => {
    const w = fake(1);
    const out = (await runTool(w.ctx, "render_page", { page: 1 })) as { image: { base64: string }; pointsPerPixel: number };
    expect(out.image.base64).toBe("iVBORw==");
    expect(out.pointsPerPixel).toBe(0.6);
    await expect(runTool(w.ctx, "render_page", { page: 1, width: 5000 })).rejects.toThrow("width");
  });

  it("fills form fields by kind", async () => {
    const w = fake(1);
    await runTool(w.ctx, "fill_form", { values: { agree: true } });
    expect(w.get()[0].fields).toEqual({ agree: "Yes" });
    await expect(runTool(w.ctx, "fill_form", { values: { agree: "maybe" } })).rejects.toThrow("true or false");
    await expect(runTool(w.ctx, "fill_form", { values: { nope: "x" } })).rejects.toThrow("no form field");
    const out = (await runTool(w.ctx, "get_form_fields", {})) as { fields: { value: string; pages: number[] }[] };
    expect(out.fields[0]).toMatchObject({ value: "Yes", pages: [1] });
  });
});
