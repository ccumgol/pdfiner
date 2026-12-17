// Settings: make PDFiner the app that opens PDFs.
import { useEffect, useState } from "react";
import { useMessages } from "../i18n/context";
import { isDefaultPdfApp, makeDefaultPdfApp } from "../platform/default-app";
import { isMac } from "../platform/menu";

export function DefaultAppSection() {
  const t = useMessages();
  const [isDefault, setIsDefault] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fail = (err: unknown) => setError(err instanceof Error ? err.message : String(err));

  useEffect(() => void isDefaultPdfApp().then(setIsDefault, fail), []);

  const make = async () => {
    try {
      setError(null);
      await makeDefaultPdfApp();
      setIsDefault(await isDefaultPdfApp());
    } catch (err) {
      fail(err);
    }
  };

  return (
    <section>
      <h3>{t.defaultApp}</h3>
      <p className="muted small">{isDefault ? t.defaultAppYes : isMac ? t.defaultAppMac : t.defaultAppWindows}</p>
      {!isDefault && <button type="button" onClick={() => void make()}>{isMac ? t.defaultAppMake : t.defaultAppOpenSettings}</button>}
      {error && <p className="status-error" role="alert">{error}</p>}
    </section>
  );
}
