// How a rewritten line (M7) looks on screen: the old line's area painted in
// the paper colour, and the new text on the old baseline in the substitute
// font the saved file gets (or, when the page's own font is kept, the
// nearest installed font of that name).
import type { CSSProperties } from "react";
import { fontLabel, keepsFont } from "../../model/font-reuse";
import { rgbToHex, type EditTextMark } from "../../model/marks";

/** CSS font families declared in App.css from the bundled Nanum fonts. */
const FAMILY = { sans: '"PDFiner Sans", "Apple SD Gothic Neo", sans-serif', serif: '"PDFiner Serif", AppleMyungjo, serif' };
/** Share of the font size above the baseline (Nanum fonts' ascent, near enough). */
const ASCENT = 0.8;

/**
 * The page's own font cannot be shown on screen, so the preview asks for an
 * installed font of the same name (Malgun Gothic for MalgunGothic) before
 * the bundled one of the same kind.
 */
function originalFamily(name: string, serif: boolean): string {
  const base = fontLabel(name).replace(/[,-](Regular|Roman|Book)$/i, "");
  const spaced = base.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[,-]/g, " ");
  const quoted = [...new Set([base, spaced])].map((f) => `"${f.replace(/"/g, "")}"`).join(", ");
  return `${quoted}, ${serif ? FAMILY.serif : FAMILY.sans}`;
}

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
    fontFamily: keepsFont(m) ? originalFamily(m.originalFont!.name, m.serif) : m.serif ? FAMILY.serif : FAMILY.sans,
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
