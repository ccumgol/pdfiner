import { describe, expect, it } from "vitest";
import { draftField, fieldNameOf, freeName, numberedName, parseOptions, type FieldMark, type FieldType } from "./field-marks";
import type { Mark } from "./marks";

const page = { x: 0, y: 0, width: 600, height: 800 };
const draft = (type: FieldType, to = { x: 100, y: 100 }, marks: readonly Mark[] = [], turn: 0 | 90 = 0) =>
  draftField({ id: "n", from: { x: 100, y: 100 }, to, type, page, turn, marks, taken: new Set(marks.flatMap((m) => (m.kind === "field" ? [m.name] : []))), label: "칸", option: (n) => `항목 ${n}` });

describe("drawing form fields", () => {
  it("puts one of the usual size where the page is clicked", () => {
    expect(draft("text")).toMatchObject({ name: "칸 1", rect: { x: 100, y: 100, width: 160, height: 20 } });
    expect(draft("text", undefined, [], 90).rect).toEqual({ x: 100, y: 0, width: 20, height: 160 });
  });
  it("uses the size and the next number of the last one of its kind", () => {
    const first: FieldMark = { ...draft("text"), id: "a", rect: { x: 0, y: 0, width: 90, height: 30 } };
    expect(draft("text", undefined, [first])).toMatchObject({ name: "칸 2", rect: { width: 90, height: 30 } });
  });
  it("draws text fields freely and check boxes square", () => {
    expect(draft("text", { x: 250, y: 130 }).rect).toEqual({ x: 100, y: 100, width: 150, height: 30 });
    expect(draft("checkbox", { x: 120, y: 110 }).rect).toEqual({ x: 100, y: 100, width: 20, height: 20 });
  });
  it("adds radio buttons to the last question with a new answer", () => {
    const one = { ...draft("radio"), id: "a" };
    expect(one).toMatchObject({ name: "칸 1", value: "항목 1" });
    expect(draft("radio", undefined, [one])).toMatchObject({ name: "칸 1", value: "항목 2" });
  });
  it("starts a list with options", () => expect(draft("choice").options).toEqual(["항목 1", "항목 2"]));
});

describe("field names and options", () => {
  it("finds free names", () => {
    expect(freeName("a", new Set())).toBe("a");
    expect(freeName("a", new Set(["a", "a 2"]))).toBe("a 3");
    expect(numberedName("a", new Set(["a 1"]))).toBe("a 2");
  });
  it("keeps dots and emptiness out of names", () => {
    expect(fieldNameOf({ ...draft("text"), name: "a.b" })).toBe("a b");
    expect(fieldNameOf({ ...draft("text"), name: " " })).toBe("Field");
  });
  it("reads one option a line", () => expect(parseOptions(" a \n\nb\na")).toEqual(["a", "b"]));
});
