// Scan settings and progress, shown in the wizard's import step.
import { useMessages } from "../../i18n/context";
import type { ColorMode, ScanSource } from "../../platform/scanner";
import { DPI_CHOICES, SCAN_ERROR_CODES, type ScanErrorCode, type Scanner } from "../../state/wizard/useScanner";

const COLORS: ColorMode[] = ["color", "gray", "blackWhite"];

function ErrorLine({ message }: { message: string }) {
  const t = useMessages();
  const known = (SCAN_ERROR_CODES as readonly string[]).includes(message);
  return <p className="wizard-error">{known ? t.scanErrors[message as ScanErrorCode] : t.scanFailed(message)}</p>;
}

function ScannerField({ scanner, disabled }: { scanner: Scanner; disabled: boolean }) {
  const t = useMessages();
  const { scanners, options, setOptions, phase, search } = scanner;
  return (
    <div className="wizard-scan-row">
      <label>
        {t.scanScanner}{" "}
        <select
          value={options.scannerId}
          disabled={disabled || scanners.length === 0}
          onChange={(e) => setOptions({ ...options, scannerId: e.target.value })}
        >
          {scanners.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </label>
      <button onClick={search} disabled={disabled}>{t.scanRefresh}</button>
      {phase.kind === "searching" && <span className="muted">{t.scanSearching}</span>}
    </div>
  );
}

function SettingsFields({ scanner, disabled }: { scanner: Scanner; disabled: boolean }) {
  const t = useMessages();
  const { options, setOptions } = scanner;
  const setSource = (source: ScanSource) => setOptions({ ...options, source });
  return (
    <>
      <fieldset className="crop-field" disabled={disabled}>
        <legend>{t.scanSource}</legend>
        <label className="crop-radio">
          <input type="radio" name="scan-source" checked={options.source === "flatbed"} onChange={() => setSource("flatbed")} />
          {t.scanFlatbed}
        </label>
        <label className="crop-radio">
          <input type="radio" name="scan-source" checked={options.source === "feeder"} onChange={() => setSource("feeder")} />
          {t.scanFeeder}
        </label>
        <label className="crop-radio">
          <input
            type="checkbox"
            checked={options.duplex}
            disabled={options.source !== "feeder"}
            onChange={(e) => setOptions({ ...options, duplex: e.target.checked })}
          />
          {t.scanDuplex}
        </label>
      </fieldset>
      <fieldset className="crop-field" disabled={disabled}>
        <legend>{t.scanColor}</legend>
        {COLORS.map((c) => (
          <label key={c} className="crop-radio">
            <input type="radio" name="scan-color" checked={options.color === c} onChange={() => setOptions({ ...options, color: c })} />
            {t.scanColors[c]}
          </label>
        ))}
      </fieldset>
      <label>
        {t.scanDpi}{" "}
        <select value={options.dpi} disabled={disabled} onChange={(e) => setOptions({ ...options, dpi: Number(e.target.value) })}>
          {DPI_CHOICES.map((d) => <option key={d} value={d}>{d} {t.scanDpiUnit}</option>)}
        </select>
      </label>
    </>
  );
}

export function ScanPanel({ scanner, onBack }: { scanner: Scanner; onBack: () => void }) {
  const t = useMessages();
  const { phase, scanners, options } = scanner;
  const working = phase.kind === "scanning" || phase.kind === "building";
  const busy = working || phase.kind === "searching";
  const noScanner = phase.kind === "idle" && scanners.length === 0;
  return (
    <div className="wizard-scan">
      <ScannerField scanner={scanner} disabled={busy} />
      {noScanner && <p className="muted">{t.scanNone}</p>}
      <SettingsFields scanner={scanner} disabled={busy} />
      {phase.kind === "scanning" && <p>{t.scanProgress(phase.pages)}</p>}
      {phase.kind === "building" && <p>{t.scanBuilding}</p>}
      {phase.kind === "error" && <ErrorLine message={phase.message} />}
      <div className="crop-actions">
        {phase.kind === "scanning" ? (
          <button onClick={scanner.cancel}>{t.scanStop}</button>
        ) : (
          <button className="primary" onClick={scanner.start} disabled={busy || !options.scannerId}>{t.scanStart}</button>
        )}
        <button onClick={onBack} disabled={working}>{t.scanBack}</button>
      </div>
    </div>
  );
}
