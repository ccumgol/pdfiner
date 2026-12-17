// The find box over the pages: the text, which place of how many, and
// previous, next and close. Enter goes on, Shift+Enter back, Escape closes.
import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useMessages } from "../i18n/context";
import type { FindState } from "../state/useFind";
import { IconButton } from "./ui/IconButton";

export function FindBar({ find }: { find: FindState }) {
  const t = useMessages();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.select(), [find.focus]);

  const none = find.ready && find.count === 0;
  const onKeyDown = (e: React.KeyboardEvent) => {
    // Enter also ends the composing of a Korean letter: that one is not "next".
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") (e.shiftKey ? find.prev : find.next)();
    else if (e.key === "Escape") find.close();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className="find-bar" role="search" onKeyDown={onKeyDown}>
      <input ref={ref} type="text" value={find.query} placeholder={t.findPlaceholder} aria-label={t.findPlaceholder} onChange={(e) => find.setQuery(e.target.value)} />
      <span className="find-count" role="status">
        {find.ready && (none ? t.findNone : t.findCount(find.index + 1, find.count))}
      </span>
      <IconButton icon={ChevronUp} label={t.findPrev} shortcut="CmdOrCtrl+Shift+G" onClick={find.prev} disabled={find.count === 0} />
      <IconButton icon={ChevronDown} label={t.findNext} shortcut="CmdOrCtrl+G" onClick={find.next} disabled={find.count === 0} />
      <IconButton icon={X} label={t.findClose} onClick={find.close} />
      {find.ready && find.textless > 0 && <p className="find-hint">{t.findTextless(find.textless)}</p>}
    </div>
  );
}
