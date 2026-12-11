// The Google Fonts search (M7-6): all families, filtered by name and
// (by default) Korean ones, most used first. Picking one downloads it once;
// it is kept on this computer afterwards.
import { useEffect, useMemo, useState } from "react";
import { useMessages } from "../../i18n/context";
import { googleFontsList, type GoogleFont } from "../../platform/files";
import { loadWebFontFace } from "../../platform/fonts";
import { useModal } from "../useModal";

/** At most this many rows are listed; typing narrows the rest. */
const MAX_ROWS = 200;

type Props = { open: boolean; onClose: () => void; onPick: (family: string) => void };
type ListState = { kind: "loading" } | { kind: "ready"; fonts: readonly GoogleFont[] } | { kind: "failed"; message: string };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function useFontList(open: boolean): ListState {
  const [state, setState] = useState<ListState>({ kind: "loading" });
  useEffect(() => {
    if (!open || state.kind === "ready") return;
    let live = true;
    setState({ kind: "loading" });
    googleFontsList()
      .then((fonts) => live && setState({ kind: "ready", fonts }))
      .catch((err: unknown) => live && setState({ kind: "failed", message: errorText(err) }));
    return () => {
      live = false;
    };
    // Fetched once per opening until it works.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return state;
}

/** Families whose name has every word of `query`, optionally only Korean ones. */
export function matchFonts(fonts: readonly GoogleFont[], query: string, koreanOnly: boolean): GoogleFont[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return fonts.filter((f) => (!koreanOnly || f.korean) && words.every((w) => f.family.toLowerCase().includes(w)));
}

export function GoogleFontDialog({ open, onClose, onPick }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  const list = useFontList(open);
  const [query, setQuery] = useState("");
  const [koreanOnly, setKoreanOnly] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const fonts = list.kind === "ready" ? list.fonts : [];
  const found = useMemo(() => matchFonts(fonts, query, koreanOnly), [fonts, query, koreanOnly]);

  const pick = async (family: string) => {
    setBusy(family);
    setProblem(null);
    try {
      await loadWebFontFace(family);
      onPick(family);
      onClose();
    } catch (err) {
      setProblem(t.webFontError(errorText(err)));
    } finally {
      setBusy(null);
    }
  };

  return (
    <dialog ref={ref} className="split-dialog font-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{t.webFontTitle}</h2>
      <div className="font-search">
        <input type="search" placeholder={t.webFontSearch} aria-label={t.webFontSearch} value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        <label>
          <input type="checkbox" checked={koreanOnly} onChange={(e) => setKoreanOnly(e.target.checked)} />
          {t.webFontKorean}
        </label>
      </div>
      {list.kind === "loading" && <p className="muted">{t.webFontLoading}</p>}
      {list.kind === "failed" && <p className="status status-error" role="alert">{t.webFontError(list.message)}</p>}
      {list.kind === "ready" && (
        <>
          <p className="muted">{t.webFontCount(Math.min(found.length, MAX_ROWS), found.length)}</p>
          <ul className="font-list">
            {found.slice(0, MAX_ROWS).map((f) => (
              <li key={f.family}>
                <button type="button" disabled={busy !== null} onClick={() => void pick(f.family)}>
                  <span className="font-name">{f.family}</span>
                  <span className="muted">{busy === f.family ? t.webFontDownloading(f.family) : (t.webFontCategories[f.category] ?? f.category)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {problem && <p className="status status-error" role="alert">{problem}</p>}
      <p className="muted small font-license">{t.webFontLicense}</p>
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>{t.webFontClose}</button>
      </div>
    </dialog>
  );
}
