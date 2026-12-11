// The marks tab: everything added to the pages, page by page. Click one to
// go to its page.
import { useMessages } from "../../i18n/context";
import type { MarkTool } from "../../i18n/marks-messages";
import type { Mark } from "../../model/marks";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";
import { TOOL_ICONS } from "../marks/tool-icons";

const SNIPPET_CHARS = 40;
const ICON_PX = 14;

/** The words a mark carries, shortened for the list. */
function snippet(m: Mark): string {
  const text = "text" in m && typeof m.text === "string" ? m.text.trim().replace(/\s+/g, " ") : "";
  return text.length > SNIPPET_CHARS ? `${text.slice(0, SNIPPET_CHARS)}…` : text;
}

function MarkRow({ m, onGo }: { m: Mark; onGo: () => void }) {
  const t = useMessages();
  const tool = m.kind as MarkTool;
  const Icon = TOOL_ICONS[tool];
  const name = t.markTools[tool] ?? m.kind;
  const words = snippet(m);
  return (
    <li>
      <button type="button" onClick={onGo} data-tip={words ? `${name}: ${words}` : name}>
        {Icon && <Icon size={ICON_PX} strokeWidth={1.75} aria-hidden />}
        <span className="mark-name">{name}</span>
        {words && <span className="mark-words">{words}</span>}
      </button>
    </li>
  );
}

export function MarksPanel({ ws, views }: { ws: Workspace; views: ViewState }) {
  const t = useMessages();
  const pages = ws.pages.flatMap((page, index) => (page.marks && page.marks.length > 0 ? [{ page, index, marks: page.marks }] : []));
  if (pages.length === 0) {
    return (
      <div className="side-tab">
        <p className="side-empty">{t.marksEmpty}</p>
      </div>
    );
  }
  return (
    <div className="side-tab marks-tab">
      {pages.map(({ page, index, marks }) => (
        <section key={page.key}>
          <h3 className="side-group">{t.marksPage(index + 1, marks.length)}</h3>
          <ul className="marks-list">
            {marks.map((m) => (
              <MarkRow key={m.id} m={m} onGo={() => views.goTo(page.key)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
