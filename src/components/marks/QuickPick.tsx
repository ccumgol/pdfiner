// The signature or stamp button with its saved ones: resting the pointer on
// it (or pressing the down arrow) drops down a box of them. One is dragged
// onto the page, or clicked and then put down with a click (see useCarry).
import { useEffect, useRef, useState, type PointerEvent, type ReactElement, type ReactNode } from "react";
import { useMessages } from "../../i18n/context";

const OPEN_DELAY_MS = 180;
const CLOSE_DELAY_MS = 300;
const BOX_WIDTH_PX = 300;
const EDGE_PX = 8;

export type QuickItem = { readonly id: string; readonly name: string; readonly preview: ReactNode };

type Props = {
  title: string;
  items: readonly QuickItem[];
  /** An item was pressed: a drag or a click starts. */
  onPress: (id: string, e: PointerEvent) => void;
  /** An item was chosen with the keyboard: it goes to the middle of the page. */
  onChoose: (id: string) => void;
  /** Opens the dialog to add and manage them. */
  onManage: () => void;
  /** Something is on its way to the page: the box is out of the way. */
  hidden: boolean;
  /** The tool button. */
  children: ReactElement;
};

type Place = { left: number; top: number };

export function QuickPick({ title, items, onPress, onChoose, onManage, hidden, children }: Props) {
  const t = useMessages();
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef(0);
  const [place, setPlace] = useState<Place | null>(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (hidden) setPlace(null);
  }, [hidden]);

  const show = () => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPlace({ left: Math.max(EDGE_PX, Math.min(r.left, window.innerWidth - BOX_WIDTH_PX - EDGE_PX)), top: r.bottom + 2 });
  };
  const later = (run: () => void, ms: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(run, ms);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setPlace(null);
  };
  if (items.length === 0) return children;

  return (
    <span
      ref={ref}
      className="quick-pick"
      data-no-tip
      onPointerEnter={() => !hidden && later(show, OPEN_DELAY_MS)}
      onPointerLeave={() => later(() => setPlace(null), CLOSE_DELAY_MS)}
      onClick={close}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && close()}
      onKeyDown={(e) => {
        if (e.key === "ArrowDown" && !place) show();
        else if (e.key === "Escape" && place) close();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {children}
      {place && !hidden && (
        <div className="quick-box" role="group" aria-label={title} style={{ ...place, width: BOX_WIDTH_PX }}>
          <div className="quick-items">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="quick-item"
                aria-label={item.name}
                onPointerDown={(e) => onPress(item.id, e)}
                // A click made with the keyboard has no pointer press before it.
                onClick={(e) => e.detail === 0 && onChoose(item.id)}
              >
                {item.preview}
              </button>
            ))}
          </div>
          <p className="muted small">{t.quickPickHint}</p>
          <button type="button" onClick={onManage}>{t.quickPickManage}</button>
        </div>
      )}
    </span>
  );
}
