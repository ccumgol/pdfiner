// Options of the form field tool: the kind of the next field, and the
// name, answer and list of the selected one.
import { useState } from "react";
import { useMessages } from "../../i18n/context";
import { FIELD_TYPES, parseOptions, type FieldMark, type FieldType } from "../../model/field-marks";
import type { AnnotateState } from "../../state/useAnnotate";
import { useModal } from "../useModal";

/** A short text kept when the box is left or Enter is pressed (one undo step). */
function ShortText({ label, hint, value, onDone }: { label: string; hint?: string; value: string; onDone: (value: string) => void }) {
  return (
    <label className="annotate-field" data-tip={hint}>
      {label}
      <input
        key={value}
        className="field-text"
        defaultValue={value}
        onBlur={(e) => {
          const next = e.target.value.trim();
          if (next && next !== value) onDone(next);
          else e.target.value = value;
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
    </label>
  );
}

function ListOptions({ options, onDone }: { options: readonly string[]; onDone: (options: string[]) => void }) {
  const t = useMessages();
  const [text, setText] = useState<string | null>(null);
  const ref = useModal(text !== null);
  const close = () => setText(null);
  const parsed = parseOptions(text ?? "");
  return (
    <>
      <button type="button" onClick={() => setText(options.join("\n"))}>{t.fieldOptions}</button>
      <dialog ref={ref} className="split-dialog field-options" onCancel={close} onClose={close}>
        <h2>{t.fieldOptionsTitle}</h2>
        <p className="muted small">{t.fieldOptionsNote}</p>
        <textarea rows={8} value={text ?? ""} aria-label={t.fieldOptionsTitle} onChange={(e) => setText(e.target.value)} />
        <div className="dialog-actions">
          <button type="button" onClick={close}>{t.protectCancel}</button>
          <button type="button" className="primary" disabled={parsed.length === 0} onClick={() => { onDone(parsed); close(); }}>{t.protectOk}</button>
        </div>
      </dialog>
    </>
  );
}

function SelectedField({ st, m }: { st: AnnotateState; m: FieldMark }) {
  const t = useMessages();
  const radio = m.field === "radio";
  return (
    <>
      <ShortText label={radio ? t.fieldGroup : t.fieldName} hint={radio ? t.fieldGroupHint : t.fieldNameHint} value={m.name} onDone={(name) => st.replace({ ...m, name })} />
      {radio && <ShortText label={t.fieldValue} value={m.value ?? ""} onDone={(value) => st.replace({ ...m, value })} />}
      {m.field === "choice" && <ListOptions options={m.options ?? []} onDone={(options) => st.replace({ ...m, options })} />}
      <label className="annotate-field">
        <input type="checkbox" checked={m.required ?? false} onChange={(e) => st.replace({ ...m, required: e.target.checked })} />
        {t.fieldRequired}
      </label>
    </>
  );
}

export function FieldOptions({ st }: { st: AnnotateState }) {
  const t = useMessages();
  const selected = st.selected?.kind === "field" ? st.selected : null;
  // Another kind is for the next field: the one just made keeps its own.
  const pick = (field: FieldType) => {
    st.select(null);
    st.setStyle({ field });
  };
  return (
    <>
      {st.tool === "field" && (
        <label className="annotate-field">
          {t.fieldType}
          <select value={st.style.field} onChange={(e) => pick(e.target.value as FieldType)}>
            {FIELD_TYPES.map((f) => <option key={f} value={f}>{t.fieldTypes[f]}</option>)}
          </select>
        </label>
      )}
      {selected && <SelectedField key={selected.id} st={st} m={selected} />}
    </>
  );
}
