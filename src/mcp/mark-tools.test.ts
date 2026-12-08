import { describe, expect, it } from "vitest";
import { parseColor } from "./mark-tools";
import { fake } from "./tools.test-kit";
import { runTool } from "./tools";

describe("MCP mark tools", () => {
  it("adds several marks to a page in one step", async () => {
    const w = fake(1);
    const out = (await runTool(w.ctx, "add_marks", {
      page: 1,
      marks: [
        { type: "highlight", rect: { x: 72, y: 100, width: 150, height: 14 } },
        { type: "note", at: { x: 230, y: 100 }, text: "Check this amount" },
        { type: "text", rect: { x: 72, y: 130, width: 200, height: 20 }, text: "Paid", color: "#0000ff", size: 14 },
        { type: "sign_here", at: { x: 300, y: 600 } },
      ],
    })) as { added: number; ids: string[] };
    expect(out.added).toBe(4);
    expect(w.get()[0].marks?.map((m) => m.kind)).toEqual(["highlight", "note", "text", "signhere"]);
    expect(w.get()[0].marks?.[3]).toMatchObject({ rect: { x: 300, y: 600, width: 120, height: 30 } });
  });

  it("adds nothing when one mark is wrong", async () => {
    const w = fake(1);
    const bad = { page: 1, marks: [{ type: "whiteout", rect: { x: 0, y: 0, width: 10, height: 10 } }, { type: "laser" }] };
    await expect(runTool(w.ctx, "add_marks", bad)).rejects.toThrow("mark 2");
    expect(w.get()[0].marks).toBeUndefined();
  });

  it("lists and removes marks by id", async () => {
    const w = fake(2);
    await runTool(w.ctx, "add_marks", { page: 2, marks: [{ type: "line", from: { x: 0, y: 0 }, to: { x: 100, y: 50 } }, { type: "whiteout", rect: { x: 1, y: 1, width: 5, height: 5 } }] });
    const list = (await runTool(w.ctx, "list_marks", {})) as { pages: { page: number; marks: { id: string; type: string }[] }[] };
    expect(list.pages.map((p) => [p.page, p.marks.map((m) => m.type)])).toEqual([[2, ["line", "whiteout"]]]);
    await runTool(w.ctx, "remove_marks", { page: 2, ids: [list.pages[0].marks[0].id] });
    expect(w.get()[1].marks?.map((m) => m.kind)).toEqual(["whiteout"]);
    await expect(runTool(w.ctx, "remove_marks", { page: 2, ids: ["nope"] })).rejects.toThrow("no mark");
  });

  it("places a saved stamp at its own shape", async () => {
    const w = fake(1);
    await runTool(w.ctx, "place_stamp", { page: 1, stamp: "Approved", at: { x: 400, y: 700 }, width: 100 });
    expect(w.get()[0].marks?.[0]).toMatchObject({ kind: "image", asset: "img1", rect: { x: 400, y: 700, width: 100, height: 50 } });
    await expect(runTool(w.ctx, "place_stamp", { page: 1, stamp: "Rejected", at: { x: 0, y: 0 } })).rejects.toThrow("no saved stamp");
  });

  it("reads colours as hex or parts", () => {
    expect(parseColor("#ff0000", [0, 0, 0])).toEqual([1, 0, 0]);
    expect(parseColor([0, 0.5, 1], [0, 0, 0])).toEqual([0, 0.5, 1]);
    expect(() => parseColor("red", [0, 0, 0])).toThrow("color");
  });
});
