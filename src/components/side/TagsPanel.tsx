// The tags tab: colour tags for the selected pages, and the tagged pages
// listed by tag. Click a page number to go there.
import { useMessages } from "../../i18n/context";
import { allTagged, PAGE_TAGS, pagesTagged, TAG_COLORS, type PageTag } from "../../model/page-tags";
import type { ViewState } from "../../state/useView";
import type { Workspace } from "../../state/useWorkspace";

function TagPicker({ ws }: { ws: Workspace }) {
  const t = useMessages();
  const keys = ws.selection.keys;
  return (
    <div className="tag-picker" role="group" aria-label={t.tagsApply}>
      {PAGE_TAGS.map((tag: PageTag) => {
        const on = allTagged(ws.pages, keys, tag);
        const tip = keys.size > 0 ? t.tagToggle(t.tagNames[tag], on, keys.size) : t.tagsNoSelection;
        return (
          <button
            key={tag}
            type="button"
            className={`tag-swatch ${on ? "on" : ""}`}
            style={{ background: TAG_COLORS[tag] }}
            aria-label={t.tagNames[tag]}
            aria-pressed={on}
            data-tip={tip}
            disabled={keys.size === 0}
            onClick={() => void ws.tagPages(keys, tag)}
          />
        );
      })}
    </div>
  );
}

export function TagsPanel({ ws, views }: { ws: Workspace; views: ViewState }) {
  const t = useMessages();
  const groups = PAGE_TAGS.map((tag) => ({ tag, pages: pagesTagged(ws.pages, tag) })).filter((g) => g.pages.length > 0);
  return (
    <div className="side-tab tags-tab">
      <h3 className="side-group">{t.tagsApply}</h3>
      <TagPicker ws={ws} />
      {ws.selection.keys.size === 0 && <p className="side-hint">{t.tagsNoSelection}</p>}
      {groups.length === 0 && <p className="side-empty">{t.tagsEmpty}</p>}
      {groups.map(({ tag, pages }) => (
        <section key={tag}>
          <h3 className="side-group">
            <span className="tag-dot" style={{ background: TAG_COLORS[tag] }} /> {t.tagNames[tag]} · {pages.length}
          </h3>
          <div className="tag-pages">
            {pages.map(({ page, index }) => (
              <button key={page.key} type="button" onClick={() => views.goTo(page.key)} data-tip={t.pageLabel(index + 1)}>
                {index + 1}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
