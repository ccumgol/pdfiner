// A column of page thumbnails beside the wizard stage. Clicking one picks
// it; a note under the number tells what the step found on that page.
import type { ThumbnailStore } from "../../engine/thumbnails";
import type { PageRef } from "../../model/pages";
import { PageThumb } from "../PageThumb";

export type StripItem = { page: PageRef; number: number; note?: string; warn?: boolean };

type Props = { thumbs: ThumbnailStore; items: StripItem[]; selectedKey: string | null; onSelect: (key: string) => void };

export function PageStrip({ thumbs, items, selectedKey, onSelect }: Props) {
  return (
    <nav className="grid-wrap wizard-strip">
      {items.map(({ page, number, note, warn }) => (
        <div key={page.key} className={`wizard-pick ${warn ? "wizard-warn" : ""}`} onClick={() => onSelect(page.key)}>
          <PageThumb thumbs={thumbs} page={page} number={number} selected={page.key === selectedKey} note={note} />
        </div>
      ))}
    </nav>
  );
}
