// The eye button of the view bar: opens a small box to choose which
// annotations the pages show, ordinary ones and signatures apart.
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../i18n/context";
import type { AnnotGroup, Shown } from "../model/annots-shown";
import { ANNOTS_KEY } from "../state/menu-commands";
import { GroupChecks } from "./GroupChecks";
import { IconButton } from "./ui/IconButton";

type Props = {
  shown: Shown;
  onToggle: (group: AnnotGroup) => void;
  /** Open the box under the button (the bar is at the top). */
  below?: boolean;
};

const BOTH: Shown = { annots: true, signed: true };

export function AnnotsButton({ shown, onToggle, below }: Props) {
  const t = useMessages();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);

  // A click elsewhere or Escape closes the box (before Escape clears the selection).
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const hiding = !shown.annots || !shown.signed;
  return (
    <span className="annots-button" ref={ref}>
      <IconButton
        icon={hiding ? EyeOff : Eye}
        label={t.annotsButton}
        hint={t.annotsButtonHint}
        shortcut={ANNOTS_KEY}
        className={hiding ? "active" : ""}
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
      />
      {open && (
        <div className={below ? "annots-popup below" : "annots-popup"} role="group" aria-label={t.annotsButton}>
          <GroupChecks found={BOTH} value={shown} onToggle={onToggle} />
        </div>
      )}
    </span>
  );
}
