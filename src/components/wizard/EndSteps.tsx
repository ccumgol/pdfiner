// The first and last wizard steps. Import: scan from a scanner, open a PDF,
// or go on with the open document. Save: the save-time image option and
// "Save as new file", with the finished pages in the strip.
import { useState, type ReactNode } from "react";
import { useMessages } from "../../i18n/context";
import type { PageRef } from "../../model/pages";
import { scannerAvailable } from "../../platform/scanner";
import { useScanner } from "../../state/wizard/useScanner";
import type { WizardState } from "../../state/wizard/useWizard";
import type { Workspace } from "../../state/useWorkspace";
import { PageStrip } from "./PageStrip";
import { ScanPanel } from "./ScanPanel";
import { StagePage } from "./StagePage";
import { WizardLayout } from "./common";

type ImportProps = { ws: Workspace; onOpen: () => void; onContinue: () => void; nav: ReactNode };

function ScanView({ ws, onBack }: { ws: Workspace; onBack: () => void }) {
  const scanner = useScanner(ws);
  return <ScanPanel scanner={scanner} onBack={onBack} />;
}

export function ImportStep({ ws, onOpen, onContinue, nav }: ImportProps) {
  const t = useMessages();
  const [scanning, setScanning] = useState(false);
  const count = ws.pages.length;
  if (scanning) {
    return (
      <WizardLayout
        title={t.wizardSteps.import}
        stage={() => <ScanView ws={ws} onBack={() => setScanning(false)} />}
        panel={<p>{t.importIntro}</p>}
        nav={nav}
      />
    );
  }
  return (
    <WizardLayout
      title={t.wizardSteps.import}
      stage={() => (
        <div className="wizard-import">
          <button className="wizard-big" onClick={() => setScanning(true)} disabled={!scannerAvailable}>
            {t.importScan}
            {!scannerAvailable && <small>{t.importScanAppOnly}</small>}
          </button>
          <button className="wizard-big" onClick={onOpen}>{t.importOpen}</button>
          {count > 0 && <button className="wizard-big primary" onClick={onContinue}>{t.importContinue(count)}</button>}
        </div>
      )}
      panel={<p>{t.importIntro}</p>}
      nav={nav}
    />
  );
}

type SaveProps = { wiz: WizardState; ws: Workspace; selected: PageRef | undefined; onSelect: (key: string) => void; onSave: () => void; nav: ReactNode };

export function SaveStep({ wiz, ws, selected, onSelect, onSave, nav }: SaveProps) {
  const t = useMessages();
  const items = wiz.preview.map((page, i) => ({ page, number: i + 1 }));
  return (
    <WizardLayout
      title={t.wizardSteps.save}
      strip={<PageStrip thumbs={ws.thumbs} items={items} selectedKey={selected?.key ?? null} onSelect={onSelect} />}
      stage={(box) => selected && <StagePage thumbs={ws.thumbs} page={selected} box={box} frame={false} />}
      panel={
        <>
          <p>{t.saveIntro}</p>
          <label className="crop-radio">
            <input type="checkbox" checked={ws.resaveImages} onChange={(e) => ws.setResaveImages(e.target.checked)} />
            {t.resaveImages}
          </label>
          <button className="primary" onClick={onSave}>{t.saveAsNew}</button>
        </>
      }
      nav={nav}
    />
  );
}
