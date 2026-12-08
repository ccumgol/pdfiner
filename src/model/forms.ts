// Form values the user sets. A field belongs to its source document and may
// have widgets on several pages, so a value is stored on every page of that
// document (one undoable step) and written wherever the field appears.
import type { FieldInfo, FieldValues } from "../engine/form-ops";
import type { DocId } from "../engine/protocol";
import type { PageRef } from "./pages";

export type { FieldInfo, FieldValues };

/** Pages with `name` set to `value` on every page of document `docId`. */
export function setFieldValue(pages: readonly PageRef[], docId: DocId, name: string, value: string): PageRef[] {
  return pages.map((p) => (p.docId === docId ? { ...p, fields: { ...p.fields, [name]: value } } : p));
}

/** The value shown for `field` on `page`: the user's, else the file's. */
export const fieldValue = (page: PageRef, field: FieldInfo): string => page.fields?.[field.name] ?? field.value;

/** The widgets of the source page behind `page`. */
export const fieldsOn = (all: readonly FieldInfo[], page: PageRef): FieldInfo[] => all.filter((f) => f.page === page.srcIndex);
