import { describe, expect, it } from "vitest";
import type { EditTextMark } from "../model/marks";
import { fake } from "./tools.test-kit";
import { runTool } from "./tools";

const edits = (w: ReturnType<typeof fake>) => (w.get()[0].marks ?? []).filter((m): m is EditTextMark => m.kind === "edittext");

describe("MCP replace_text", () => {
  it("rewrites the lines holding the text as Edit text marks", async () => {
    const w = fake(2);
    const out = await runTool(w.ctx, "replace_text", { page: 1, find: "$40", replace: "$45" });
    expect(out).toEqual({ page: 1, changed: [{ before: "Total due: $40", after: "Total due: $45" }] });
    expect(edits(w).map((m) => [m.text, m.original, m.cover])).toEqual([["Total due: $45", "Total due: $40", false]]);
  });

  it("changes the same edit again instead of stacking a second one", async () => {
    const w = fake(1);
    await runTool(w.ctx, "replace_text", { page: 1, find: "$40", replace: "$45" });
    await runTool(w.ctx, "replace_text", { page: 1, find: "$45", replace: "" });
    expect(edits(w).map((m) => m.text)).toEqual(["Total due: "]);
  });

  it("says so when the text is not on the page, and needs reading allowed", async () => {
    await expect(runTool(fake(2).ctx, "replace_text", { page: 2, find: "Total", replace: "x" })).rejects.toThrow("no line");
    await expect(runTool(fake(1, { content: false }).ctx, "replace_text", { page: 1, find: "Total", replace: "x" })).rejects.toThrow("has not allowed");
    await expect(runTool(fake(1).ctx, "replace_text", { page: 1, find: "Total", replace: "x", paper_color: "white" })).rejects.toThrow("paper_color");
  });
});
