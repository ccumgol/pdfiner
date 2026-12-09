// The Help menu's pages (M8-6): the manual in the app's language, and the
// licenses of PDFiner and what it includes. Both are static pages in
// public/help, shown in a frame so they work offline and in the browser.
import { useMessages } from "../i18n/context";
import type { HelpPage } from "../state/menu-commands";
import { useModal } from "./useModal";

type Props = { page: HelpPage | null; onClose: () => void };

export function HelpDialog({ page, onClose }: Props) {
  const t = useMessages();
  const ref = useModal(page !== null);
  const src = page === "licenses" ? "help/licenses.html" : t.helpPage;
  return (
    <dialog ref={ref} className="split-dialog help-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{page === "licenses" ? t.helpLicenses : t.helpManual}</h2>
      {page && <iframe className="help-frame" src={src} title={page === "licenses" ? t.helpLicenses : t.helpManual} />}
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={onClose}>{t.helpClose}</button>
      </div>
    </dialog>
  );
}
