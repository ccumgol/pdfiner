// Carrying a saved signature or stamp to the page: either dragged there with
// the button held, or picked with a click and put down with the next one.
// Escape, or a press outside the page, lets go of it.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const DRAG_START_PX = 5;

export type Carried<T> = { readonly item: T; readonly x: number; readonly y: number };

/** `drop` puts the item down at a window point; false when that is not on the page. */
export function useCarry<T>(drop: (item: T, x: number, y: number) => boolean) {
  const [carried, setCarried] = useState<Carried<T> | null>(null);
  const latest = useRef({ drop, carried });
  latest.current = { drop, carried };
  const stop = useRef<() => void>(() => undefined);

  const press = (item: T, e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const from = { x: e.clientX, y: e.clientY };
    let dragging = false;
    const move = (ev: PointerEvent) => {
      dragging ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) >= DRAG_START_PX;
      if (dragging) setCarried({ item, x: ev.clientX, y: ev.clientY });
    };
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    const up = (ev: PointerEvent) => {
      end();
      if (!dragging) return setCarried({ item, x: ev.clientX, y: ev.clientY });
      setCarried(null);
      latest.current.drop(item, ev.clientX, ev.clientY);
    };
    const cancel = () => {
      end();
      setCarried(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    stop.current = end;
  };
  useEffect(() => () => stop.current(), []);

  const carrying = carried !== null;
  useEffect(() => {
    if (!carrying) return;
    const move = (e: PointerEvent) => setCarried((c) => c && { ...c, x: e.clientX, y: e.clientY });
    const down = (e: PointerEvent) => {
      const item = latest.current.carried?.item;
      setCarried(null);
      // Put down on the page, the press must not also draw or select there.
      if (item === undefined || !latest.current.drop(item, e.clientX, e.clientY)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      stop.current();
      setCarried(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [carrying]);

  return { carried, press };
}
