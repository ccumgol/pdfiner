// The box where a text box or a note is typed, in page space. Leaving the
// box (or Escape, or Cmd/Ctrl+Enter) finishes; Enter makes a new line.
// A rewritten line (M7) is one line, so Enter finishes it.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { useMessages } from "../../i18n/context";
import { missingChars } from "../../model/font-reuse";
import { WebFontTip } from "./WebFontTip";
import { rgbToHex, type EditTextMark, type Mark } from "../../model/marks";
import { textBoxLook, vOffset } from "../../model/text-box";
import type { Editing } from "../../state/useAnnotate";
import { EditTextCover, editTextStyle } from "./EditTextView";
import { CALLOUT_PAD, MARK_FONT, textBoxStyle, uprightBoxStyle } from "./MarkView";

const NOTE_BOX = { width: 180, height: 90 };
const NOTE_FONT_PT = 11;
/** Rough width of a character, in em, so the line box grows while typing. */
const EM_PER_CHAR = 0.6;
const EDIT_LINE_HEIGHT = 1.2;
/** keyCode browsers report for keys taken by an input method. */
const IME_KEY_CODE = 229;
/** The font tip sits this many font sizes below the line's baseline. */
const TIP_GAP_EM = 0.5;

/** Under a rewritten line: the characters its own font lacks, so the line will be saved in the substitute. */
function FontTip({ m }: { m: EditTextMark }) {
  const t = useMessages();
  if (!m.originalFont || m.keepFont === false) return null;
  const missing = missingChars(m.text, m.originalFont);
  if (missing.length === 0) return null;
  const style: CSSProperties = { position: "absolute", left: m.rect.x, top: m.baseline + m.size * TIP_GAP_EM };
  return <div className="edit-font-tip" role="status" style={style}>{t.markFontMissing(missing.join(" "), m.serif)}</div>;
}

/**
 * Extra space above the text so a text box set to sit its text in the middle
 * or at the bottom shows it there while typing too (a textarea cannot do that
 * by itself). Measured as the text changes.
 */
function useVAlignPad(ref: RefObject<HTMLTextAreaElement | null>, mark: Mark, text: string): number {
  const [pad, setPad] = useState(0);
  const look = mark.kind === "text" ? textBoxLook(mark) : null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !look || look.valign === "top" || mark.kind !== "text") return;
    // Shrunk to nothing, the box's scroll height is just the text plus its margins.
    const { height, paddingTop } = el.style;
    el.style.height = "0px";
    el.style.paddingTop = `${look.padding}px`;
    const textHeight = el.scrollHeight - 2 * look.padding;
    el.style.height = height;
    el.style.paddingTop = paddingTop;
    setPad(vOffset(look.valign, mark.rect.height - 2 * look.padding, textHeight));
  }, [ref, look?.valign, look?.padding, mark, text]);
  return look && look.valign !== "top" ? pad : 0;
}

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
  const vPad = useVAlignPad(ref, mark, text);

  if (mark.kind === "edittext") {
    const live = { ...mark, text };
    return (
      <>
        <EditTextCover m={mark} />
        <FontTip m={live} />
        <WebFontTip m={live} style={{ position: "absolute", left: live.rect.x, top: live.baseline + live.size * TIP_GAP_EM }} />
        <input
          ref={(el) => el?.focus()}
          className="mark-editor mark-editor-edittext"
          style={{ ...editTextStyle(live), width: Math.max(mark.rect.width, text.length * mark.size * EM_PER_CHAR), height: mark.size * EDIT_LINE_HEIGHT }}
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
      ? { ...uprightBoxStyle(mark.rect, mark.turn), ...textBoxStyle(mark, true), fontSize: mark.size, color: rgbToHex(mark.color) }
      : mark.kind === "callout"
        ? { ...uprightBoxStyle(mark.rect), padding: CALLOUT_PAD, boxSizing: "border-box", fontSize: mark.size, color: rgbToHex(mark.color) }
        : { left: mark.at.x, top: mark.at.y, ...NOTE_BOX, fontSize: NOTE_FONT_PT };

  const look = mark.kind === "text" ? textBoxLook(mark) : null;
  return (
    <textarea
      ref={ref}
      className={`mark-editor mark-editor-${mark.kind}`}
      style={{ ...style, fontFamily: MARK_FONT, ...(look && vPad > 0 ? { paddingTop: look.padding + vPad } : {}) }}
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
