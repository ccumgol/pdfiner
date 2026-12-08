// Step 4: only the pages that may need a look (content past the frame, no
// content found, tilt not measured), each with the reason. A page can be
// opened on the adjust screen to fix it by hand, or marked as fine.
import type { ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import type { WizardState } from "../../state/wizard/useWizard";
import type { Workspace } from "../../state/useWorkspace";
import { PageStrip } from "./PageStrip";
import { StagePage } from "./StagePage";
import { WizardLayout } from "./common";

type Props = { wiz: WizardState; ws: Workspace; selectedKey: string | null; onSelect: (key: string) => void; onAdjust: (key: string) => void; nav: ReactNode };

export function ReviewStep({ wiz, ws, selectedKey, onSelect, onAdjust, nav }: Props) {
  const t = useMessages();
  const numberOf = (key: string) => ws.pages.findIndex((p) => p.key === key) + 1;
  const items = wiz.review.map(({ page, reasons }) => ({
    page,
    number: numberOf(page.key),
    note: reasons.map((r) => t.reviewReasons[r]).join(", "),
    warn: true,
  }));
  const current = wiz.review.find((r) => r.page.key === selectedKey) ?? wiz.review[0];
  return (
    <WizardLayout
      title={t.wizardSteps.review}
      strip={items.length > 0 && <PageStrip thumbs={ws.thumbs} items={items} selectedKey={current?.page.key ?? null} onSelect={onSelect} />}
      stage={(box) => (current ? <StagePage thumbs={ws.thumbs} page={current.page} box={box} frame /> : <p className="muted">{t.reviewNone}</p>)}
      panel={
        <>
          <p>{wiz.review.length > 0 ? t.reviewIntro : t.reviewNone}</p>
          {!wiz.place.contents && !wiz.place.keep && <p className="muted crop-notice">{t.reviewNoPlace}</p>}
          {current && (
            <>
              <ul className="wizard-reasons">
                {current.reasons.map((r) => (
                  <li key={r}>{t.reviewReasons[r]}</li>
                ))}
              </ul>
              <button className="primary" onClick={() => onAdjust(current.page.key)}>{t.reviewFix}</button>
              <button onClick={() => wiz.dismiss(current.page.key)}>{t.reviewDismiss}</button>
            </>
          )}
        </>
      }
      nav={nav}
    />
  );
}
