// The settings window: how the app looks (button names, tooltips, language)
// new-version checks (Mac app) and a way into the AI connection settings.
// Changes apply at once.
import { useMessages } from "../i18n/context";
import { LANGUAGES, type LanguageChoice } from "../model/settings";
import { useSettings } from "../state/settings-context";
import { canBeDefaultApp } from "../platform/default-app";
import { DefaultAppSection } from "./DefaultAppSection";
import { useModal } from "./useModal";

/** `onCheckUpdates`: only where the app updates itself (the Mac app). */
type Props = { open: boolean; onClose: () => void; onMcp?: () => void; onCheckUpdates?: () => void };

export function SettingsDialog({ open, onClose, onMcp, onCheckUpdates }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  const { settings, change } = useSettings();
  return (
    <dialog ref={ref} className="split-dialog settings-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{t.settingsTitle}</h2>
      <section>
        <h3>{t.settingsLook}</h3>
        <label className="settings-row">
          <input type="checkbox" checked={settings.tooltips} onChange={(e) => change({ tooltips: e.target.checked })} />
          <span>
            {t.settingsTooltips}
            <small className="muted">{t.settingsTooltipsHint}</small>
          </span>
        </label>
        <label className="settings-row">
          <input type="checkbox" checked={settings.labels} onChange={(e) => change({ labels: e.target.checked })} />
          <span>
            {t.viewLabels}
            <small className="muted">{t.viewLabelsHint}</small>
          </span>
        </label>
        <label className="settings-row settings-select">
          {t.settingsLanguage}
          <select value={settings.language} onChange={(e) => change({ language: e.target.value as LanguageChoice })}>
            {LANGUAGES.map((l) => <option key={l} value={l}>{t.settingsLanguages[l]}</option>)}
          </select>
        </label>
      </section>
      {canBeDefaultApp && open && <DefaultAppSection />}
      {onCheckUpdates && (
        <section>
          <h3>{t.settingsUpdates}</h3>
          <label className="settings-row">
            <input type="checkbox" checked={settings.updates} onChange={(e) => change({ updates: e.target.checked })} />
            <span>
              {t.settingsUpdates}
              <small className="muted">{t.settingsUpdatesHint}</small>
            </span>
          </label>
          <button type="button" onClick={() => { onClose(); onCheckUpdates(); }}>{t.settingsCheckNow}</button>
        </section>
      )}
      {onMcp && (
        <section>
          <h3>{t.mcpButton}</h3>
          <p className="muted small">{t.settingsMcpHint}</p>
          <button type="button" onClick={() => { onClose(); onMcp(); }}>{t.settingsMcpOpen}</button>
        </section>
      )}
      <p className="muted small">{t.settingsLocal}</p>
      <div className="dialog-actions">
        <button type="button" onClick={onClose}>{t.webFontClose}</button>
      </div>
    </dialog>
  );
}
