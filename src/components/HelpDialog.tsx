// The Help menu's pages (M8-6): the manual in the app's language, and the
// licenses of PDFiner and what it includes. Both are static pages in
// public/help, shown in a frame so they work offline and in the browser.
import { useMessages } from "../i18n/context";
import type { HelpPage } from "../state/menu-commands";
import { isMac } from "../platform/menu";
import { openSupportPage } from "../platform/support";
import { useModal } from "./useModal";

/** Shows the support link on a Mac (the Windows app comes from the Store) and opens it in the web browser. */
function showSupportLink(frame: HTMLIFrameElement): void {
  const note = frame.contentDocument?.getElementById("support");
  if (!isMac || !note) return;
  note.hidden = false;
  note.querySelector("a")?.addEventListener("click", (e) => {
    e.preventDefault();
    openSupportPage().catch((err: unknown) => console.error("Could not open the support page", err));
  });
}

type Props = { page: HelpPage | null; onClose: () => void };

export function HelpDialog({ page, onClose }: Props) {
  const t = useMessages();
  const ref = useModal(page !== null);
  const src = page === "licenses" ? "help/licenses.html" : t.helpPage;
  return (
    <dialog ref={ref} className="split-dialog help-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{page === "licenses" ? t.helpLicenses : t.helpManual}</h2>
      {page && <iframe className="help-frame" src={src} title={page === "licenses" ? t.helpLicenses : t.helpManual} onLoad={(e) => showSupportLink(e.currentTarget)} />}
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={onClose}>{t.helpClose}</button>
      </div>
    </dialog>
  );
}
