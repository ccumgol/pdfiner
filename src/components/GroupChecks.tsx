// Check boxes for the two groups of annotations (see model/annots-shown.ts),
// used on screen and before printing.
import { useMessages } from "../i18n/context";
import type { AnnotGroup, Shown } from "../model/annots-shown";

type Props = {
  /** Only these groups are offered. */
  found: Shown;
  value: Shown;
  onToggle: (group: AnnotGroup) => void;
};

export function GroupChecks({ found, value, onToggle }: Props) {
  const t = useMessages();
  return (
    <>
      {found.annots && (
        <label className="check">
          <input type="checkbox" checked={value.annots} onChange={() => onToggle("annots")} />
          <span>{t.groupAnnots}<small>{t.groupAnnotsNote}</small></span>
        </label>
      )}
      {found.signed && (
        <label className="check">
          <input type="checkbox" checked={value.signed} onChange={() => onToggle("signed")} />
          <span>{t.groupSigned}</span>
        </label>
      )}
    </>
  );
}
