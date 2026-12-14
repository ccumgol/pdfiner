// Says, while a line in a Google font is typed, which letters that font lacks:
// such a line is saved in the built-in Nanum font instead (text-edit-ops webFits).
import { useEffect, useState, type CSSProperties } from "react";
import { useMessages } from "../../i18n/context";
import { lackedChars, type Coverage } from "../../model/font-cmap";
import type { EditTextMark } from "../../model/marks";
import { parseWebFont } from "../../model/web-font";
import { webFontCoverage } from "../../platform/fonts";

/** The letters of `text` the Google font `family` lacks; empty until the font is read, or if it cannot be. */
export function useWebFontLacks(family: string | undefined, text: string): string[] {
  const [coverage, setCoverage] = useState<{ family: string; coverage: Coverage } | null>(null);
  useEffect(() => {
    if (!family) return;
    let live = true;
    webFontCoverage(family)
      .then((c) => live && setCoverage({ family, coverage: c }))
      // Not knowing only drops the early warning; the save still checks every letter.
      .catch((err: unknown) => console.warn("could not read the Google font's letters", family, err));
    return () => {
      live = false;
    };
  }, [family]);
  if (!family || coverage?.family !== family) return [];
  return lackedChars(text, coverage.coverage);
}

type Props = { m: EditTextMark; style?: CSSProperties; className?: string };

export function WebFontTip({ m, style, className = "edit-font-tip" }: Props) {
  const t = useMessages();
  const lacks = useWebFontLacks(m.webFont || undefined, m.text);
  if (!m.webFont || lacks.length === 0) return null;
  return (
    <div className={className} role="status" style={style}>
      {t.webFontMissing(parseWebFont(m.webFont).family, lacks.join(" "), m.serif)}
    </div>
  );
}
