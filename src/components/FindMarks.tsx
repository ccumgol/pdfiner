// The found places on one page, in page space (points); the current one
// stands out and is scrolled into view.
import { createContext, useContext, useEffect, useRef } from "react";
import type { Hit } from "../model/find";
import type { FoundMarks } from "../state/useFind";

export const FoundContext = createContext<FoundMarks>({ hits: [], active: null });

function HitMark({ hit, active }: { hit: Hit; active: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "center", inline: "nearest" });
  }, [active]);
  return (
    <>
      {hit.areas.map((r, i) => (
        <span key={i} ref={i === 0 ? ref : undefined} className={active ? "find-hit active" : "find-hit"} style={{ left: r.x, top: r.y, width: r.width, height: r.height }} />
      ))}
    </>
  );
}

export function FindMarks({ pageKey }: { pageKey: string }) {
  const { hits, active } = useContext(FoundContext);
  return (
    <>
      {hits.map((h, i) => (h.pageKey === pageKey ? <HitMark key={i} hit={h} active={h === active} /> : null))}
    </>
  );
}
