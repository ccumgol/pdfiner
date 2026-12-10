// A colour picker for the annotate bar.
import { useEffect, useRef, useState } from "react";

/**
 * A colour input that applies its colour once, when the picker closes
 * (the native "change" event), so dragging across the palette makes one
 * undo step instead of dozens.
 */
export function ColorField({ value, onPick }: { value: string; onPick: (hex: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [shown, setShown] = useState(value);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => setShown(value), [value]);
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const onChange = () => pick.current(input.value);
    input.addEventListener("change", onChange);
    return () => input.removeEventListener("change", onChange);
  }, []);
  return <input ref={ref} type="color" value={shown} onChange={(e) => setShown(e.target.value)} />;
}
