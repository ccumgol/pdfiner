// Form fields drawn on a page (text boxes to fill in, check boxes, radio
// buttons, drop-down lists). On save they become real form fields
// (engine/field-ops.ts), which belong to the page like the fields a file has.
import type { CropRect, Size } from "./crop";
import { isSideways, MIN_MARK_PT, rectForDisplayBox, rectFromPoints, shownTopLeft, type Mark, type Point } from "./marks";
import type { PageRef, Rotation } from "./pages";

export const FIELD_TYPES = ["text", "multiline", "checkbox", "radio", "choice"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type FieldMark = {
  readonly id: string;
  readonly kind: "field";
  readonly rect: CropRect;
  readonly field: FieldType;
  /** What the field is called; radio buttons of one name are one question. */
  readonly name: string;
  /** Radio buttons: the answer this one stands for. */
  readonly value?: string;
  /** Drop-down lists: what can be picked. */
  readonly options?: readonly string[];
  /** Readers ask for it before a form is sent. */
  readonly required?: boolean;
  /** Page rotation it was placed for: it reads upright when the page is turned so. */
  readonly turn?: Rotation;
};

/** Shown size of a field put down with a click, in points. */
const SIZES: Readonly<Record<FieldType, Size>> = {
  text: { width: 160, height: 20 },
  multiline: { width: 240, height: 60 },
  checkbox: { width: 14, height: 14 },
  radio: { width: 14, height: 14 },
  choice: { width: 140, height: 20 },
};
const MULTILINE_FONT_PT = 10;
const LIST_FONT_MIN_PT = 6;
const LIST_FONT_MAX_PT = 12;
const LIST_FONT_SHARE = 0.6;

export const isToggle = (type: FieldType) => type === "checkbox" || type === "radio";

/** Font size in points; 0 lets the reader fit it to the field. */
export function fieldFontSize(m: FieldMark): number {
  if (m.field === "multiline") return MULTILINE_FONT_PT;
  if (m.field !== "choice") return 0;
  // Fitted to a list's field, text would fill it to the edges.
  const height = isSideways(m.turn) ? m.rect.width : m.rect.height;
  return Math.round(Math.min(LIST_FONT_MAX_PT, Math.max(LIST_FONT_MIN_PT, height * LIST_FONT_SHARE)));
}

/** The name in the file: a dot would mean a field inside a field. */
export const fieldNameOf = (m: FieldMark): string => m.name.replaceAll(".", " ").trim() || "Field";

/** `name`, or "name 2", "name 3"… when it is taken. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`)) return `${name} ${n}`;
}

/** "label 1", "label 2"…: the first not taken. */
export function numberedName(label: string, taken: ReadonlySet<string>): string {
  for (let n = 1; ; n++) if (!taken.has(`${label} ${n}`)) return `${label} ${n}`;
}

const fieldsIn = (marks: readonly Mark[] | undefined) => (marks ?? []).filter((m): m is FieldMark => m.kind === "field");

/** The names of all fields drawn on `pages`. */
export const drawnNames = (pages: readonly PageRef[]): string[] => pages.flatMap((p) => fieldsIn(p.marks).map((m) => m.name));

type Draft = { id: string; from: Point; to: Point; type: FieldType; page: CropRect; turn: Rotation; marks: readonly Mark[]; taken: ReadonlySet<string>; label: string; option: (n: number) => string };

/** A dragged field has the size of the drag; a clicked one that of the last of its kind on the page. */
function fieldRect({ from, to, type, page, turn, marks }: Draft): CropRect {
  const dragged = rectFromPoints(from, to);
  if (dragged.width >= MIN_MARK_PT && dragged.height >= MIN_MARK_PT) {
    if (!isToggle(type)) return dragged;
    const side = Math.max(dragged.width, dragged.height);
    return { x: to.x < from.x ? from.x - side : from.x, y: to.y < from.y ? from.y - side : from.y, width: side, height: side };
  }
  const last = fieldsIn(marks).filter((m) => m.field === type).pop();
  const size = last
    ? isSideways(last.turn) ? { width: last.rect.height, height: last.rect.width } : { width: last.rect.width, height: last.rect.height }
    : SIZES[type];
  const r = rectForDisplayBox(from, size, turn);
  const into = (v: number, start: number, room: number) => Math.min(Math.max(v, start), start + Math.max(0, room));
  return { ...r, x: into(r.x, page.x, page.width - r.width), y: into(r.y, page.y, page.height - r.height) };
}

/** The field a press from `from` to `to` makes, named after its kind. The next radio button joins the last one's question. */
export function draftField(d: Draft): FieldMark {
  const base = { id: d.id, kind: "field" as const, rect: fieldRect(d), field: d.type, ...(d.turn ? { turn: d.turn } : {}) };
  if (d.type !== "radio") {
    return { ...base, name: numberedName(d.label, d.taken), ...(d.type === "choice" ? { options: [d.option(1), d.option(2)] } : {}) };
  }
  const group = fieldsIn(d.marks).filter((m) => m.field === "radio").pop()?.name;
  const answers = new Set(fieldsIn(d.marks).filter((m) => m.field === "radio" && m.name === group).map((m) => m.value ?? ""));
  let n = 1;
  while (answers.has(d.option(n))) n++;
  return { ...base, name: group ?? numberedName(d.label, d.taken), value: d.option(n) };
}

/** The shown top-left corner, where the name is written on screen. */
export const fieldCorner = (m: FieldMark) => shownTopLeft(m.rect, m.turn ?? 0);

/** One option a line, empty and repeated ones left out. */
export const parseOptions = (text: string): string[] => [...new Set(text.split("\n").map((s) => s.trim()).filter(Boolean))];
