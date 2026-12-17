import { describe, expect, it } from "vitest";
import { ALL_SHOWN } from "../model/annots-shown";
import type { FieldMark } from "../model/field-marks";
import type { Rotation } from "../model/pages";
import { makeFormPdf, makePdf } from "../test/fixtures";
import { readFields } from "./form-ops";
import { composePdf, openPdf } from "./pdf-ops";

const at = (x: number, y: number, width = 100, height = 20) => ({ x, y, width, height });
const FIELDS: FieldMark[] = [
  { id: "1", kind: "field", field: "text", name: "성명", rect: at(50, 50), required: true },
  { id: "2", kind: "field", field: "multiline", name: "주소", rect: at(50, 80, 200, 60) },
  { id: "3", kind: "field", field: "checkbox", name: "동의", rect: at(50, 160, 14, 14) },
  { id: "4", kind: "field", field: "radio", name: "성별", value: "남", rect: at(50, 190, 14, 14) },
  { id: "5", kind: "field", field: "radio", name: "성별", value: "여", rect: at(90, 190, 14, 14) },
  { id: "6", kind: "field", field: "choice", name: "크기", options: ["작게", "크게"], rect: at(50, 220) },
];
const compose = (marks: FieldMark[], from = makePdf(1), more = {}) => composePdf([{ doc: openPdf(from), srcIndex: 0, rotation: 0, marks }], more);
const summary = (bytes: Uint8Array) => readFields(openPdf(bytes)).map((f) => [f.name, f.kind, f.value]);

describe("fields drawn on a page", () => {
  it("become form fields of the saved file", () => {
    const fields = readFields(openPdf(compose(FIELDS)));
    expect(fields.map((f) => [f.name, f.kind, f.onState ?? f.options])).toEqual([
      ["성명", "text", []],
      ["주소", "text", []],
      ["동의", "checkbox", "Yes"],
      ["성별", "radio", "남"],
      ["성별", "radio", "여"],
      ["크기", "choice", ["작게", "크게"]],
    ]);
    expect(fields[0].rect).toEqual(at(50, 50));
    expect(fields[1].multiline).toBe(true);
  });

  it("can be filled in once saved", () => {
    const values = { 성명: "홍길동", 주소: "서울시\n종로구", 동의: "Yes", 성별: "여", 크기: "크게" };
    const filled = composePdf([{ doc: openPdf(compose(FIELDS)), srcIndex: 0, rotation: 0, fields: values }]);
    expect(Object.fromEntries(readFields(openPdf(filled)).map((f) => [f.name, f.value]))).toEqual(values);
    const text = openPdf(composePdf([{ doc: openPdf(filled), srcIndex: 0, rotation: 0 }], { final: true, shown: ALL_SHOWN })).loadPage(0).toStructuredText("").asText();
    expect(text).toContain("홍길동");
    expect(text).toContain("크게");
  });

  it("stay when annotations are left out", () => {
    expect(summary(compose(FIELDS, makePdf(1), { shown: { annots: false, signed: false } }))).toHaveLength(6);
  });

  it("get names of their own next to the fields of the file", () => {
    const out = compose([{ ...FIELDS[0], name: "name" }, { ...FIELDS[0], id: "x", name: "a.b" }, { ...FIELDS[0], id: "y", name: "a b" }], makeFormPdf());
    expect(summary(out).map(([name]) => name)).toEqual(["name", "agree", "color", "color", "size", "name 2", "a b", "a b 2"]);
  });

  it.each([0, 90, 180, 270] as Rotation[])("show their text upright on a page turned %i", (turn) => {
    const mark: FieldMark = { ...FIELDS[0], turn, rect: turn % 180 === 0 ? at(100, 100, 120, 20) : at(100, 100, 20, 120) };
    const saved = composePdf([{ doc: openPdf(makePdf(1)), srcIndex: 0, rotation: turn, marks: [mark] }]);
    const filled = composePdf([{ doc: openPdf(saved), srcIndex: 0, rotation: 0, fields: { 성명: "Hello there" } }], { final: true });
    const page = openPdf(filled).loadPage(0);
    const json = JSON.parse(page.toStructuredText("").asJSON()) as { blocks: { lines: { text: string; bbox: { w: number; h: number } }[] }[] };
    const line = json.blocks.flatMap((b) => b.lines ?? []).find((l) => l.text.includes("Hello"));
    expect(line).toBeDefined();
    expect(line!.bbox.w).toBeGreaterThan(line!.bbox.h);
  });
});
