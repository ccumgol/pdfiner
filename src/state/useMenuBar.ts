// Keeps the native menu bar in step with the focused document: installs it
// when a label, enabled state or check mark changes, and again whenever this
// window gets focus. Commands always run with the latest render's state.
import { useEffect, useRef } from "react";
import { hasMenu, installMenu, onWindowFocus } from "../platform/menu";
import { allCommands, menuSignature, type MenuItemSpec, type MenuSection } from "./menu-commands";

/** The sections with each command calling the newest version of itself. */
function latestOf(menus: readonly MenuSection[], latest: { current: readonly MenuSection[] }): MenuSection[] {
  const run = (id: string) => {
    const now = latest.current.flatMap((m) => allCommands(m.items)).find((c) => c.id === id);
    if (now?.enabled) now.run();
  };
  const wrap = (items: readonly MenuItemSpec[]): MenuItemSpec[] =>
    items.map((i) => (i === "-" ? i : { ...i, run: () => run(i.id), ...(i.items ? { items: wrap(i.items) } : {}) }));
  return menus.map((m) => ({ ...m, items: wrap(m.items) }));
}

export function useMenuBar(menus: readonly MenuSection[], appName: string, windowTitle: string, onError: (err: unknown) => void) {
  const latest = useRef(menus);
  latest.current = menus;
  const signature = menuSignature(menus);
  const install = useRef(() => {});
  install.current = () => void installMenu(latestOf(latest.current, latest), appName, windowTitle).catch(onError);

  useEffect(() => {
    if (hasMenu) install.current();
  }, [signature]);

  useEffect(() => onWindowFocus(() => install.current()), []);
}

export { hasMenu };
