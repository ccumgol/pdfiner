// Form fields of one page as real inputs, laid over the page in page space
// (the layer is scaled with the page). Text commits when the field is left
// (one undo step per field, not per letter); choices commit at once.
import { useEffect, useState, type CSSProperties } from "react";
import { useMessages } from "../../i18n/context";
import type { DocId } from "../../engine/protocol";
import { fieldValue, type FieldInfo } from "../../model/forms";
import type { PageRef } from "../../model/pages";

/** Font size for text in a field, from its height (points). */
const fontFor = (f: FieldInfo) => Math.max(6, Math.min(14, f.rect.height * 0.7));
const MULTILINE_FONT_PT = 10;

type FillField = (name: string, value: string) => void;

const boxStyle = (f: FieldInfo): CSSProperties => ({ left: f.rect.x, top: f.rect.y, width: f.rect.width, height: f.rect.height });

function TextField({ field, value, fill }: { field: FieldInfo; value: string; fill: FillField }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => text !== value && fill(field.name, text);
  const common = {
    className: "form-field",
    style: { ...boxStyle(field), fontSize: field.multiline ? MULTILINE_FONT_PT : fontFor(field) },
    value: text,
    disabled: field.readOnly,
    "aria-label": field.name,
    ...(field.maxLen > 0 ? { maxLength: field.maxLen } : {}),
    onBlur: commit,
  };
  if (field.multiline) return <textarea {...common} onChange={(e) => setText(e.target.value)} />;
  return (
    <input
      {...common}
      type="text"
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

function ToggleField({ field, value, fill, group }: { field: FieldInfo; value: string; fill: FillField; group: string }) {
  const on = field.onState ?? "Yes";
  const isRadio = field.kind === "radio";
  return (
    <input
      className="form-field form-toggle"
      style={boxStyle(field)}
      type={isRadio ? "radio" : "checkbox"}
      name={isRadio ? group : undefined}
      checked={value === on}
      disabled={field.readOnly}
      aria-label={`${field.name} ${on}`}
      onChange={(e) => fill(field.name, isRadio || e.target.checked ? on : "Off")}
    />
  );
}

function ChoiceField({ field, value, fill }: { field: FieldInfo; value: string; fill: FillField }) {
  const options = field.options.includes(value) || value === "" ? field.options : [value, ...field.options];
  return (
    <select
      className="form-field"
      style={{ ...boxStyle(field), fontSize: fontFor(field) }}
      value={value}
      disabled={field.readOnly}
      aria-label={field.name}
      onChange={(e) => fill(field.name, e.target.value)}
    >
      {value === "" && <option value="" />}
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

type Props = { page: PageRef; fields: readonly FieldInfo[]; fill: (docId: DocId, name: string, value: string) => void };

export function FormLayer({ page, fields, fill }: Props) {
  const t = useMessages();
  const fillHere: FillField = (name, value) => fill(page.docId, name, value);
  return (
    <div className="form-layer" title={fields.some((f) => f.readOnly) ? t.formReadOnly : undefined}>
      {fields.map((f, i) => {
        const value = fieldValue(page, f);
        const key = `${f.name}#${i}`;
        if (f.kind === "text") return <TextField key={key} field={f} value={value} fill={fillHere} />;
        if (f.kind === "checkbox" || f.kind === "radio")
          return <ToggleField key={key} field={f} value={value} fill={fillHere} group={`${page.key}-${f.name}`} />;
        if (f.kind === "choice") return <ChoiceField key={key} field={f} value={value} fill={fillHere} />;
        return null;
      })}
    </div>
  );
}
