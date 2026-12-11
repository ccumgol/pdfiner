// The app settings for every component, and their changes. A change made in
// one window reaches the others through the browser's storage event.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { DEFAULT_SETTINGS, loadSettings, SETTINGS_KEY, storeSettings, type Settings } from "../model/settings";

type SettingsState = { settings: Settings; change: (patch: Partial<Settings>) => void };

const SettingsContext = createContext<SettingsState>({ settings: DEFAULT_SETTINGS, change: () => {} });

export const useSettings = () => useContext(SettingsContext);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => loadSettings(localStorage));

  useEffect(() => {
    const fromOtherWindow = (e: StorageEvent) => e.key === SETTINGS_KEY && setSettings(loadSettings(localStorage));
    window.addEventListener("storage", fromOtherWindow);
    return () => window.removeEventListener("storage", fromOtherWindow);
  }, []);

  const change = useCallback((patch: Partial<Settings>) => {
    setSettings((was) => {
      const next = { ...was, ...patch };
      storeSettings(localStorage, next);
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, change }}>{children}</SettingsContext.Provider>;
}
