// What the new version added, after an update or from the Help menu.
import { useMessages } from "../../i18n/context";
import type { News } from "../../model/whats-new";
import { useModal } from "../useModal";

type Props = { news: readonly News[]; onClose: () => void };

export function WhatsNewDialog({ news, onClose }: Props) {
  const t = useMessages();
  const ref = useModal(news.length > 0);
  return (
    <dialog ref={ref} className="split-dialog update-dialog whats-new" onCancel={onClose} onClose={onClose}>
      <h2>{t.whatsNewTitle}</h2>
      <div className="whats-new-list">
        {news.map((n) => (
          <section key={n.version}>
            <h3>{t.whatsNewVersion(n.version)}</h3>
            <ul>{t.whatsNewItems(n).map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
        ))}
      </div>
      <div className="dialog-actions">
        <button type="button" className="primary" onClick={onClose}>{t.helpClose}</button>
      </div>
    </dialog>
  );
}
