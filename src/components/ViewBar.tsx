// Bottom bar: the page panel switch, paging, and how pages are fitted.
import { useMessages } from "../i18n/context";
import type { ViewSettings } from "../model/view";

type Props = {
  view: ViewSettings;
  onChange: (change: Partial<ViewSettings>) => void;
  /** 1-based number of the page in view, and the page count. */
  page: number;
  total: number;
  onPage: (delta: -1 | 1) => void;
};

export function ViewBar({ view, onChange, page, total, onPage }: Props) {
  const t = useMessages();
  const set = onChange;
  const pressed = (on: boolean) => ({ className: on ? "active" : "", "aria-pressed": on });
  return (
    <footer className="view-bar">
      <button {...pressed(view.sidebar)} onClick={() => set({ sidebar: !view.sidebar })} title={t.viewSidebarHint}>
        {t.viewSidebar}
      </button>
      {view.sidebar && (
        <>
          <span className="sep" />
          <button onClick={() => onPage(-1)} disabled={page <= 1} aria-label={t.viewPrev} title={t.viewPrev}>◀</button>
          <span className="view-page-number">{t.pageOf(page, total)}</span>
          <button onClick={() => onPage(1)} disabled={page >= total} aria-label={t.viewNext} title={t.viewNext}>▶</button>
          <span className="spacer" />
          <span className="segmented">
            <button {...pressed(view.fit === "page")} onClick={() => set({ fit: "page" })}>{t.viewFitPage}</button>
            <button {...pressed(view.fit === "width")} onClick={() => set({ fit: "width" })}>{t.viewFitWidth}</button>
          </span>
          <button {...pressed(view.continuous)} onClick={() => set({ continuous: !view.continuous })}>
            {t.viewContinuous}
          </button>
          <button {...pressed(view.twoUp)} onClick={() => set({ twoUp: !view.twoUp })}>{t.viewTwoUp}</button>
        </>
      )}
    </footer>
  );
}
