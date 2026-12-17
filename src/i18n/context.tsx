import { createContext, useContext, type ReactNode } from "react";
import { isAndroidApp } from "../platform/os";
import { useSettings } from "../state/settings-context";
import { detectLocale, messagesFor, type Messages } from "./messages";

const I18nContext = createContext<Messages>(messagesFor(detectLocale(navigator.languages), isAndroidApp));

export function I18nProvider({ children }: { children: ReactNode }) {
  const { language } = useSettings().settings;
  const messages = messagesFor(language === "auto" ? detectLocale(navigator.languages) : language, isAndroidApp);
  return <I18nContext.Provider value={messages}>{children}</I18nContext.Provider>;
}

export function useMessages(): Messages {
  return useContext(I18nContext);
}
