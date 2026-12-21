// The box where several page lines are rewritten together: the old lines
// are covered in the paper colour and the box shows one row per line, on
// the lines' own spacing. Leaving the box or Cmd/Ctrl+Enter finishes;
// Escape puts the lines back as they were; Enter starts a new row.
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import { rgbToHex } from "../../model/marks";
import { blockArea, lineStep } from "../../model/text-block";
import { coverArea } from "../../model/text-edit";
import type { BlockEditing } from "../../state/useAnnotate";

/** keyCode browsers report for keys taken by an input method. */
const IME_KEY_CODE = 229;
/** Share of the font size above the baseline (as for single lines). */
const ASCENT = 0.8;

type Props = { block: BlockEditing; onDone: (text: string | null) => void };

export function BlockEditor({ block, onDone }: Props) {
  const t = useMessages();
  const [text, setText] = useState(block.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);
  const finish = (value: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(value);
  };
  useEffect(() => ref.current?.focus(), []);

  const first = block.lines[0];
  const step = lineStep(block.lines);
  const area = blockArea(block.lines);
  const size = Math.min(first.size, first.rect.height);
  const top = first.baseline - size * ASCENT - (step - size) / 2;
  // As tall as the rows typed: the page below stays visible until a row reaches it.
  const rows = Math.max(block.lines.length, text.split("\n").length);
  const paper = rgbToHex(block.paper);
  return (
    <>
      {block.lines.map((l, k) => {
        const r = coverArea(l);
        return <div key={k} className="edit-text-cover" style={{ position: "absolute", left: r.x, top: r.y, width: r.width, height: r.height, background: paper }} />;
      })}
      <textarea
        ref={ref}
        className="mark-editor block-editor"
        aria-label={t.markBlockEditor}
        value={text}
        spellCheck={false}
        style={{
          position: "absolute",
          left: area.x,
          top,
          width: area.width + size * 2,
          height: step * rows,
          fontSize: size,
          lineHeight: `${step}px`,
          fontFamily: first.serif ? '"PDFiner Serif", serif' : '"PDFiner Sans", sans-serif',
          background: paper,
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => finish(text)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing || e.keyCode === IME_KEY_CODE) return;
          if (e.key === "Escape") finish(null);
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) finish(text);
        }}
      />
    </>
  );
}
