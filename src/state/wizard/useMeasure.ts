// Runs one measurement per page in turn (skew or content detection) with
// progress, a stop button and a failure flag. Only one run at a time.
import { useRef, useState } from "react";
import type { PageRef } from "../../model/pages";

export type Progress = { n: number; total: number };

export function useMeasure() {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [failed, setFailed] = useState(false);
  const stopped = useRef(false);

  /** Results by page key, or null when stopped or when the engine failed. */
  const measureAll = async <T,>(pages: readonly PageRef[], measure: (p: PageRef) => Promise<T>) => {
    const results = new Map<string, T>();
    stopped.current = false;
    setFailed(false);
    try {
      for (const [i, p] of pages.entries()) {
        if (stopped.current) return null;
        setProgress({ n: i + 1, total: pages.length });
        results.set(p.key, await measure(p));
      }
      return results;
    } catch {
      setFailed(true);
      return null;
    } finally {
      setProgress(null);
    }
  };

  return { progress, failed, measureAll, stop: () => (stopped.current = true) };
}

export type Measure = ReturnType<typeof useMeasure>;
