import { describe, expect, it } from "vitest";
import { makePdf } from "../test/fixtures";
import { EngineState, errorInfo, handlers } from "./handlers";
import { PdfOpsError } from "./pdf-ops";

describe("engine handlers", () => {
  it("opens, renders, saves and closes a document", () => {
    const state = new EngineState();
    const { docId, pages } = handlers.open(state, { bytes: makePdf(2) });
    expect(pages).toHaveLength(2);
    expect(handlers.render(state, { docId, index: 1, scale: 0.25 }).width).toBe(153);
    const { files } = handlers.compose(state, { groups: [[{ docId, srcIndex: 1, rotation: 90 }]] });
    expect(files).toHaveLength(1);
    handlers.close(state, { docId });
    expect(() => handlers.render(state, { docId, index: 0, scale: 1 })).toThrowError(/Unknown document/);
  });

  it("gives each document its own id", () => {
    const state = new EngineState();
    const a = handlers.open(state, { bytes: makePdf(1) });
    const b = handlers.open(state, { bytes: makePdf(1) });
    expect(a.docId).not.toBe(b.docId);
  });
});

describe("errorInfo", () => {
  it("keeps PdfOpsError codes and wraps others", () => {
    expect(errorInfo(new PdfOpsError("not-pdf", "x"))).toEqual({ code: "not-pdf", message: "x" });
    expect(errorInfo(new Error("boom"))).toEqual({ code: "internal", message: "boom" });
    expect(errorInfo("text")).toEqual({ code: "internal", message: "text" });
  });
});

describe("compose handler", () => {
  it("merges pages from two documents and splits into groups", () => {
    const state = new EngineState();
    const a = handlers.open(state, { bytes: makePdf(3) }).docId;
    const b = handlers.open(state, { bytes: makePdf(2) }).docId;
    const { files } = handlers.compose(state, {
      groups: [
        [
          { docId: b, srcIndex: 1, rotation: 0 },
          { docId: a, srcIndex: 0, rotation: 90 },
        ],
        [{ docId: a, srcIndex: 2, rotation: 0 }],
      ],
    });
    expect(files).toHaveLength(2);
    const first = handlers.open(state, { bytes: files[0] });
    expect(first.pages.map((p) => [p.width, p.height])).toEqual([
      [612, 792],
      [792, 612],
    ]);
    expect(handlers.open(state, { bytes: files[1] }).pages).toHaveLength(1);
  });
});
