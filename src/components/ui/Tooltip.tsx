// One tooltip for the whole window: any element with `data-tip` shows it
// after a short pause under the pointer or on keyboard focus. Unlike the
// native `title`, it appears quickly and matches the app's look.
import { useEffect, useState } from "react";
import { useSettings } from "../../state/settings-context";

const SHOW_DELAY_MS = 350;
const GAP_PX = 6;

type Tip = { text: string; x: number; y: number; above: boolean };

function tipFor(el: HTMLElement): Tip | null {
  const text = el.dataset.tip;
  if (!text) return null;
  const r = el.getBoundingClientRect();
  const above = r.bottom + 40 > window.innerHeight;
  return { text, x: r.left + r.width / 2, y: above ? r.top - GAP_PX : r.bottom + GAP_PX, above };
}

/** Not inside `data-no-tip`: something of its own drops down there. */
const tipped = (target: EventTarget | null) =>
  target instanceof Element && !target.closest("[data-no-tip]") ? target.closest<HTMLElement>("[data-tip]") : null;

export function Tooltip() {
  const enabled = useSettings().settings.tooltips;
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    // A finger has no hover: a tap must not leave a tip behind (nor the focus it gives the button).
    let byTouch = false;
    const show = (e: Event) => {
      if (byTouch || (e instanceof PointerEvent && e.pointerType === "touch")) return;
      const el = tipped(e.target);
      if (el === current) return;
      current = el;
      window.clearTimeout(timer);
      setTip(null);
      if (el) timer = window.setTimeout(() => setTip(tipFor(el)), SHOW_DELAY_MS);
    };
    const press = (e: PointerEvent) => {
      byTouch = e.pointerType === "touch";
      hide();
    };
    const typed = () => {
      byTouch = false;
    };
    const hide = () => {
      current = null;
      window.clearTimeout(timer);
      setTip(null);
    };
    document.addEventListener("pointerover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("pointerdown", press);
    document.addEventListener("keydown", typed);
    document.addEventListener("focusout", hide);
    window.addEventListener("blur", hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("keydown", typed);
      document.removeEventListener("focusout", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);
  if (!tip || !enabled) return null;
  return (
    <div className={`tooltip ${tip.above ? "tooltip-above" : ""}`} role="tooltip" style={{ left: tip.x, top: tip.y }}>
      {tip.text}
    </div>
  );
}
