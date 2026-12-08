import { describe, expect, it } from "vitest";
import type { FieldInfo } from "../engine/form-ops";
import { fieldsOn, fieldValue, setFieldValue } from "./forms";
import type { PageRef } from "./pages";

const page = (key: string, docId: number, srcIndex: number): PageRef => ({ key, docId, srcIndex, rotation: 0, width: 612, height: 792 });
const field: FieldInfo = {
  page: 1, name: "name", kind: "text", rect: { x: 0, y: 0, width: 10, height: 10 },
  value: "Kim", options: [], readOnly: false, multiline: false, maxLen: 0,
};

describe("form values", () => {
  it("sets a value on every page of the same document only", () => {
    const pages = [page("a", 1, 0), page("b", 1, 1), page("c", 2, 1)];
    const next = setFieldValue(pages, 1, "name", "Lee");
    expect(next.map((p) => p.fields?.name)).toEqual(["Lee", "Lee", undefined]);
    expect(next[2]).toBe(pages[2]);
    expect(pages[0].fields).toBeUndefined();
  });

  it("shows the user's value, else the file's", () => {
    const p = page("b", 1, 1);
    expect(fieldValue(p, field)).toBe("Kim");
    expect(fieldValue(setFieldValue([p], 1, "name", "")[0], field)).toBe("");
  });

  it("finds the widgets of a page's source page", () => {
    expect(fieldsOn([field], page("x", 1, 1))).toEqual([field]);
    expect(fieldsOn([field], page("x", 1, 0))).toEqual([]);
  });
});
