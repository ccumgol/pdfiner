// The box where a text box or a note is typed, in page space. Leaving the
// box (or Escape, or Cmd/Ctrl+Enter) finishes; Enter makes a new line.
// A rewritten line (M7) is one line, so Enter finishes it.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { rgbToHex } from "../../model/marks";
import type { Editing } from "../../state/useAnnotate";
import { EditTextCover, editTextStyle } from "./EditTextView";
import { CALLOUT_PAD, MARK_FONT, uprightBoxStyle } from "./MarkView";

const NOTE_BOX = { width: 180, height: 90 };
const NOTE_FONT_PT = 11;
/** Rough width of a character, in em, so the line box grows while typing. */
const EM_PER_CHAR = 0.6;
const EDIT_LINE_HEIGHT = 1.2;
/** keyCode browsers report for keys taken by an input method. */
const IME_KEY_CODE = 229;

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

  if (mark.kind === "edittext") {
    return (
      <>
        <EditTextCover m={mark} />
        <input
          ref={(el) => el?.focus()}
          className="mark-editor mark-editor-edittext"
          style={{ ...editTextStyle(mark), width: Math.max(mark.rect.width, text.length * mark.size * EM_PER_CHAR), height: mark.size * EDIT_LINE_HEIGHT }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={finish}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            // Enter that confirms a Korean syllable being composed is not the end of the line.
            if (e.nativeEvent.isComposing || e.keyCode === IME_KEY_CODE) return;
            if (e.key === "Escape" || e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
        />
      </>
    );
  }

  const style: CSSProperties =
    mark.kind === "text"
      ? { ...uprightBoxStyle(mark.rect, mark.turn), fontSize: mark.size, color: rgbToHex(mark.color) }
      : mark.kind === "callout"
        ? { ...uprightBoxStyle(mark.rect), padding: CALLOUT_PAD, boxSizing: "border-box", fontSize: mark.size, color: rgbToHex(mark.color) }
        : { left: mark.at.x, top: mark.at.y, ...NOTE_BOX, fontSize: NOTE_FONT_PT };

  return (
    <textarea
      ref={ref}
      className={`mark-editor mark-editor-${mark.kind}`}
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
