import { createContext, useContext, type ReactNode } from "react";
import { detectLocale, messagesFor, type Messages } from "./messages";

const I18nContext = createContext<Messages>(messagesFor(detectLocale(navigator.languages)));

export function I18nProvider({ children }: { children: ReactNode }) {
  const messages = messagesFor(detectLocale(navigator.languages));
  return <I18nContext.Provider value={messages}>{children}</I18nContext.Provider>;
}

export function useMessages(): Messages {
  return useContext(I18nContext);
}
