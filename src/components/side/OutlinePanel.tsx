// The table of contents tab: bookmarks in page order, nested by level.
// Click to go to the page, double-click to rename; the buttons under the
// list act on the chosen entry. Every change is an undoable page edit.
import { IndentDecrease, IndentIncrease, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMessages } from "../../i18n/context";
import { MAX_LEVEL, outlineOf, type OutlineEntry } from "../../model/outline";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";
import { IconButton } from "../ui/IconButton";

const INDENT_PX = 14;
const BASE_PAD_PX = 8;

function TitleEditor({ entry, onDone }: { entry: OutlineEntry; onDone: (title: string | null) => void }) {
  const [text, setText] = useState(entry.title);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.select(), []);
  return (
    <input
      ref={ref}
      className="outline-title-input"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => onDone(text)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") onDone(text);
        if (e.key === "Escape") onDone(null);
      }}
    />
  );
}

export function OutlinePanel({ ws, views }: { ws: Workspace; views: ViewState }) {
  const t = useMessages();
  const entries = outlineOf(ws.pages);
  const [chosen, setChosen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  /** Ids before an add, so the new entry can be opened for its name. */
  const before = useRef<ReadonlySet<string> | null>(null);

  useEffect(() => {
    if (!before.current) return;
    const added = entries.find((e) => !before.current?.has(e.id));
    if (!added) return;
    before.current = null;
    setChosen(added.id);
    setEditing(added.id);
  }, [entries]);

  const current = entries.find((e) => e.id === chosen) ?? null;
  const add = () => {
    if (!views.currentKey) return;
    before.current = new Set(entries.map((e) => e.id));
    void ws.outline.add(views.currentKey, t.outlineNewTitle(views.index + 1), current?.level ?? 0);
  };
  const finish = (entry: OutlineEntry, title: string | null) => {
    setEditing(null);
    if (title !== null && title.trim() && title !== entry.title) void ws.outline.update(entry.id, { title });
  };
  const shift = (delta: 1 | -1) => current && void ws.outline.update(current.id, { level: current.level + delta });

  return (
    <div className="side-tab outline-tab">
      {entries.length === 0 ? (
        <p className="side-empty">{t.outlineEmpty}</p>
      ) : (
        <ul className="outline-list" role="tree">
          {entries.map((e) => (
            <li
              key={e.id}
              role="treeitem"
              aria-selected={e.id === chosen}
              className={e.id === chosen ? "chosen" : ""}
              style={{ paddingLeft: BASE_PAD_PX + e.level * INDENT_PX }}
              onClick={() => {
                setChosen(e.id);
                views.goTo(e.pageKey);
              }}
              onDoubleClick={() => setEditing(e.id)}
              data-tip={editing === e.id ? undefined : t.outlineRename}
            >
              {editing === e.id ? (
                <TitleEditor entry={e} onDone={(title) => finish(e, title)} />
              ) : (
                <>
                  <span className="outline-title">{e.title}</span>
                  <span className="outline-page">{t.outlinePage(e.pageIndex + 1)}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="side-actions">
        <IconButton icon={Plus} label={t.outlineAdd} hint={t.outlineAddHint} showLabel onClick={add} disabled={!views.currentKey} />
        <span className="spacer" />
        <IconButton icon={IndentDecrease} label={t.outlineOutdent} onClick={() => shift(-1)} disabled={!current || current.level === 0} />
        <IconButton icon={IndentIncrease} label={t.outlineIndent} onClick={() => shift(1)} disabled={!current || current.level >= MAX_LEVEL} />
        <IconButton icon={Trash2} label={t.outlineRemove} onClick={() => current && void ws.outline.remove(current.id)} disabled={!current} />
      </div>
    </div>
  );
}
