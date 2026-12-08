// The box where a text box or a note is typed, in page space. Leaving the
// box (or Escape, or Cmd/Ctrl+Enter) finishes; Enter makes a new line.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { rgbToHex } from "../../model/marks";
import type { Editing } from "../../state/useAnnotate";
import { MARK_FONT, uprightBoxStyle } from "./MarkView";

const NOTE_BOX = { width: 180, height: 90 };
const NOTE_FONT_PT = 11;

/** `shownHeight` is how tall the typed text is, in page points, as shown. */
type Props = { editing: Editing; onDone: (text: string, shownHeight?: number) => void };

export function TextEditor({ editing, onDone }: Props) {
  const { mark } = editing;
  const [text, setText] = useState(mark.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    // The editor sits in the page-space layer, so its height is in points.
    onDone(text, ref.current?.scrollHeight);
  };

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const style: CSSProperties =
    mark.kind === "text"
      ? { ...uprightBoxStyle(mark.rect, mark.turn), fontSize: mark.size, color: rgbToHex(mark.color) }
      : { left: mark.at.x, top: mark.at.y, ...NOTE_BOX, fontSize: NOTE_FONT_PT };

  return (
    <textarea
      ref={ref}
      className={`mark-editor ${mark.kind === "note" ? "mark-editor-note" : ""}`}
      style={{ ...style, fontFamily: MARK_FONT }}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={finish}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
          e.preventDefault();
          finish();
        }
      }}
    />
  );
}
