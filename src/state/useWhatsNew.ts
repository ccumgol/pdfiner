// Shows what is new once, at the first start of a newer version; the Help
// menu shows it again.
import { useEffect, useState } from "react";
import { lastVersion, newsBetween, SEEN_VERSION_KEY, type News } from "../model/whats-new";
import { APP_VERSION } from "../platform/version";
import { isFirstWindow } from "../platform/windows";

/** News since the version used before; none for someone new to the app. */
function unseenNews(): readonly News[] {
  if (!isFirstWindow()) return [];
  const last = lastVersion(localStorage);
  return last === null ? [] : newsBetween(last, APP_VERSION);
}

export function useWhatsNew() {
  const [news, setNews] = useState<readonly News[]>(unseenNews);
  useEffect(() => {
    try {
      if (isFirstWindow()) localStorage.setItem(SEEN_VERSION_KEY, APP_VERSION);
    } catch (err) {
      // Only means the news shows again at the next start.
      console.warn("could not keep the version seen", err);
    }
  }, []);
  const all = newsBetween(null, APP_VERSION);
  return { news, close: () => setNews([]), show: all.length > 0 ? () => setNews(all) : undefined };
}
