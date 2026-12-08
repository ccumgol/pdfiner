// State of the scan clean-up wizard: the current step, the per-step state
// (straighten, paper & placement), the pages as previewed with every draft
// applied, and the pages that need a look.
import { useMemo, useState } from "react";
import type { PageRef } from "../../model/pages";
import { applyPageDraft } from "../../model/wizard-draft";
import { reviewReasons, setCrops, WIZARD_STEPS, type ReviewReason } from "../../model/wizard";
import type { Workspace } from "../useWorkspace";
import { useMeasure } from "./useMeasure";
import { useWizardPlace } from "./useWizardPlace";
import { useWizardSkew } from "./useWizardSkew";

export type ReviewItem = { page: PageRef; reasons: ReviewReason[] };

export function useWizard(ws: Workspace, startStep = 0) {
  const [stepIndex, setStepIndex] = useState(startStep);
  const measure = useMeasure();
  const skew = useWizardSkew(ws, measure);
  const place = useWizardPlace(ws, measure);

  const preview: PageRef[] = useMemo(() => {
    const skewed = skew.draft ? applyPageDraft(ws.pages, skew.draft) : ws.pages;
    return place.draft ? setCrops(skewed, place.draft) : skewed;
  }, [ws.pages, skew.draft, place.draft]);

  // Pages the person looked at and marked as fine on the "check pages" step.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  const review: ReviewItem[] = useMemo(() => {
    // An angle set by hand (here or on the adjust screen) counts as checked.
    const skewChecked = (p: PageRef) => skew.measured.has(p.key) || (p.skew ?? 0) !== 0;
    return ws.pages
      .filter((page) => !dismissed.has(page.key))
      .map((page) => ({
        page,
        reasons: place.contents
          ? reviewReasons(page, place.contents.get(page.key), skewChecked(page))
          : skewChecked(page)
            ? []
            : (["noSkew"] as ReviewReason[]),
      }))
      .filter((item) => item.reasons.length > 0);
  }, [ws.pages, place.contents, skew.measured, dismissed]);

  const go = (delta: number) => setStepIndex((i) => Math.min(Math.max(i + delta, 0), WIZARD_STEPS.length - 1));
  const step = WIZARD_STEPS[stepIndex];
  // On the straighten step, Undo first steps back through the draft.
  const draftUndo = step === "skew";

  return {
    step,
    stepIndex,
    isLast: stepIndex === WIZARD_STEPS.length - 1,
    go,
    measure,
    skew,
    place,
    preview,
    review,
    dismiss: (key: string) => setDismissed((d) => new Set([...d, key])),
    undo: () => (draftUndo && skew.canUndo ? skew.undo() : void ws.undo()),
    redo: () => (draftUndo && skew.canRedo ? skew.redo() : void ws.redo()),
  };
}

export type WizardState = ReturnType<typeof useWizard>;
