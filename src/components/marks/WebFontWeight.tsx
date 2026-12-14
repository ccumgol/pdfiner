// The weight of a line's Google font (thin to black, as the family offers).
// Picking one downloads that weight once; the line shows it when it is ready.
import { useEffect, useState } from "react";
import { useMessages } from "../../i18n/context";
import { parseWebFont, webFontKey } from "../../model/web-font";
import { familyWeights, loadWebFontFace } from "../../platform/fonts";

type Props = { webFont: string; onPick: (webFont: string) => void };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function useWeights(family: string): readonly number[] {
  const [weights, setWeights] = useState<{ family: string; list: readonly number[] } | null>(null);
  useEffect(() => {
    let live = true;
    familyWeights(family)
      .then((list) => live && setWeights({ family, list }))
      // Without the list only the weight in use is offered.
      .catch((err: unknown) => console.warn("could not read the font weights", family, err));
    return () => {
      live = false;
    };
  }, [family]);
  return weights?.family === family ? weights.list : [];
}

export function WebFontWeight({ webFont, onPick }: Props) {
  const t = useMessages();
  const { family, weight } = parseWebFont(webFont);
  const weights = useWeights(family);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = weights.includes(weight) ? weights : [...weights, weight].sort((a, b) => a - b);
  if (shown.length < 2) return null;

  const pick = async (next: number) => {
    const key = webFontKey(family, next);
    setBusy(true);
    setProblem(null);
    try {
      await loadWebFontFace(key);
      onPick(key);
    } catch (err) {
      setProblem(t.webFontError(errorText(err)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <label className="annotate-field">
      {t.webFontWeight}
      <select value={weight} disabled={busy} onChange={(e) => void pick(Number(e.target.value))}>
        {shown.map((w) => (
          <option key={w} value={w}>{t.webFontWeightName(w)}</option>
        ))}
      </select>
      {busy && <span className="muted small">{t.webFontDownloading(family)}</span>}
      {problem && <span className="status-error small" role="alert">{problem}</span>}
    </label>
  );
}
