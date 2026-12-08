import { describe, expect, it } from "vitest";
import rustTools from "../../src-tauri/src/mcp/tools.rs?raw";
import { fake } from "./tools.test-kit";
import { runTool, TOOL_NAMES, ToolError, withMargin } from "./tools";

describe("MCP tools", () => {
  it("reports pages without their content", async () => {
    const { ctx } = fake(2);
    const out = (await runTool(ctx, "get_status", {})) as { pageCount: number; pages: object[] };
    expect(out.pageCount).toBe(2);
    expect(out.pages[0]).toEqual({ page: 1, file: "scan.pdf", sourcePage: 1, width: 600, height: 800, rotation: 0, marks: 0 });
  });

  it("turns, deletes and moves pages by their numbers", async () => {
    const w = fake(4);
    await runTool(w.ctx, "rotate_pages", { pages: [1, 2], degrees: 180 });
    expect(w.get().map((p) => p.rotation)).toEqual([180, 180, 0, 0]);
    await runTool(w.ctx, "delete_pages", { pages: [3] });
    expect(w.get().map((p) => p.key)).toEqual(["k1", "k2", "k4"]);
    await runTool(w.ctx, "move_pages", { pages: [3], before: 1 });
    expect(w.get().map((p) => p.key)).toEqual(["k4", "k1", "k2"]);
  });

  it("refuses page numbers that do not exist, and deleting everything", async () => {
    const { ctx } = fake(2);
    await expect(runTool(ctx, "delete_pages", { pages: [3] })).rejects.toThrow(ToolError);
    await expect(runTool(ctx, "delete_pages", { pages: [1.5] })).rejects.toThrow(ToolError);
    await expect(runTool(ctx, "delete_pages", { pages: [1, 2] })).rejects.toThrow("every page");
    await expect(runTool(ctx, "rotate_pages", { pages: [1], degrees: 45 })).rejects.toThrow(ToolError);
  });

  it("straightens what it can measure and says what it could not", async () => {
    const w = fake(3, { skew: (p) => (p.srcIndex === 1 ? null : -0.8) });
    expect(await runTool(w.ctx, "deskew_pages", {})).toEqual({ straightened: 2, notMeasured: [2] });
    expect(w.get().map((p) => p.skew)).toEqual([-0.8, undefined, -0.8]);
  });

  it("crops to content with a margin, skipping blank pages", async () => {
    const w = fake(3);
    expect(await runTool(w.ctx, "crop_to_content", { margin: 10 })).toEqual({ cropped: 2, blankPages: [3] });
    expect(w.get()[0].crop).toEqual({ x: 40, y: 50, width: 420, height: 520 });
    await expect(runTool(w.ctx, "crop_pages", { pages: [1], rect: { x: 0, y: 0, width: 700, height: 10 } })).rejects.toThrow("inside the page");
    await runTool(w.ctx, "crop_pages", { pages: [1], remove: true });
    expect(w.get()[0].crop).toBeUndefined();
  });

  it("saves only what the user allows", async () => {
    const yes = fake(3);
    expect(await runTool(yes.ctx, "save_pdf", { path: "/Users/me/a.pdf", pages: [2, 3] })).toEqual({ saved: "/Users/me/a.pdf", pages: 2, protected: false });
    const no = fake(3, { save: false });
    await expect(runTool(no.ctx, "save_pdf", { path: "/Users/me/a.pdf" })).rejects.toThrow("did not allow");
  });

  it("needs an open PDF for page tools, and knows its tools", async () => {
    const { ctx } = fake(0);
    await expect(runTool(ctx, "undo", {})).rejects.toThrow("open_pdf");
    expect(await runTool(ctx, "open_pdf", { paths: ["/Users/me/b.pdf"] })).toEqual({ addedPages: 1, skipped: [], pageCount: 1 });
    await expect(runTool(ctx, "format_disk", {})).rejects.toThrow("unknown tool");
  });
});

describe("withMargin", () => {
  it("stays inside the page", () => {
    expect(withMargin({ x: 5, y: 5, width: 590, height: 790 }, 20, { width: 600, height: 800 })).toEqual({ x: 0, y: 0, width: 600, height: 800 });
  });
});

describe("the tool list", () => {
  it("matches the tools the Rust side announces", () => {
    const announced = [...rustTools.matchAll(/tool\("([a-z_]+)"/g)].map((m) => m[1]);
    expect([...announced].sort()).toEqual([...TOOL_NAMES].sort());
  });
});
