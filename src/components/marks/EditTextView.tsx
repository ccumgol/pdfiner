// How a rewritten line (M7) looks on screen: the old line's area painted in
// the paper colour, and the new text on the old baseline in the same
// substitute font the saved file gets.
import type { CSSProperties } from "react";
import { rgbToHex, type EditTextMark } from "../../model/marks";

/** CSS font families declared in App.css from the bundled Nanum fonts. */
const FAMILY = { sans: '"PDFiner Sans", "Apple SD Gothic Neo", sans-serif', serif: '"PDFiner Serif", AppleMyungjo, serif' };
/** Share of the font size above the baseline (Nanum fonts' ascent, near enough). */
const ASCENT = 0.8;

/** Style placing text of `m` so its baseline sits on the old line's baseline. */
export function editTextStyle(m: EditTextMark): CSSProperties {
  return {
    position: "absolute",
    left: m.rect.x,
    top: m.baseline - m.size * ASCENT,
    minWidth: m.rect.width,
    height: m.size,
    fontSize: m.size,
    lineHeight: 1,
    fontFamily: m.serif ? FAMILY.serif : FAMILY.sans,
    color: rgbToHex(m.color),
    whiteSpace: "pre",
  };
}

/** The paper colour over the old line. */
export function EditTextCover({ m }: { m: EditTextMark }) {
  const { x, y, width, height } = m.rect;
  return <div className="edit-text-cover" style={{ position: "absolute", left: x, top: y, width, height, background: rgbToHex(m.paper) }} />;
}

export function EditTextShape({ m }: { m: EditTextMark }) {
  return (
    <>
      <EditTextCover m={m} />
      <div className="mark-text edit-text" style={editTextStyle(m)}>{m.text}</div>
    </>
  );
}
