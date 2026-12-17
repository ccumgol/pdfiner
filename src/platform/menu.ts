// The native menu bar (M11-3) from the command list: the app menu on macOS,
// the window's own menu on Windows. Each window installs its menu again when
// it gets focus (macOS has one menu bar for all windows). Not in a browser.
import { isTauri } from "@tauri-apps/api/core";
import { CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu, type MenuItemOptions } from "@tauri-apps/api/menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { MenuItemSpec, MenuSection } from "../state/menu-commands";
import { APP_BUILD, APP_VERSION } from "./version";

export const hasMenu = isTauri();
export const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);

type Item = MenuItem | CheckMenuItem | PredefinedMenuItem | Submenu;

let generation = 0;
const separator = () => PredefinedMenuItem.new({ item: "Separator" });

/** "&" marks an access key in native menus; doubled, it is shown. */
const shownText = (label: string) => label.replaceAll("&", "&&");

async function itemFor(spec: MenuItemSpec, prefix: string): Promise<Item> {
  if (spec === "-") return separator();
  if (spec.items) {
    const items = await Promise.all(spec.items.map((i) => itemFor(i, prefix)));
    return Submenu.new({ id: `${prefix}${spec.id}`, text: shownText(spec.label), enabled: spec.enabled, items });
  }
  const options: MenuItemOptions = {
    id: `${prefix}${spec.id}`,
    text: shownText(spec.label),
    enabled: spec.enabled,
    action: () => spec.run(),
    ...(spec.accel ? { accelerator: spec.accel } : {}),
  };
  return spec.checked === undefined ? MenuItem.new(options) : CheckMenuItem.new({ ...options, checked: spec.checked });
}

const predefined = (item: "Cut" | "Copy" | "Paste" | "Minimize" | "Maximize" | "Fullscreen" | "CloseWindow" | "Hide" | "HideOthers" | "ShowAll" | "Quit" | "Services") =>
  PredefinedMenuItem.new({ item });

/**
 * The About window: version and build. macOS writes "Version 1.0 (build)"
 * from shortVersion and version; Windows writes "version (shortVersion)".
 */
const aboutItem = (appName: string) =>
  PredefinedMenuItem.new({
    item: {
      About: isMac
        ? { name: appName, shortVersion: APP_VERSION, version: APP_BUILD }
        : { name: appName, version: APP_VERSION, shortVersion: `build ${APP_BUILD}` },
    },
  });

/** macOS: the menu named after the app (About … Quit). */
async function appMenu(appName: string, extra: readonly Item[]): Promise<Submenu> {
  const items = await Promise.all([
    aboutItem(appName),
    separator(),
    ...extra,
    ...(extra.length > 0 ? [separator()] : []),
    predefined("Services"),
    separator(),
    predefined("Hide"),
    predefined("HideOthers"),
    predefined("ShowAll"),
    separator(),
    predefined("Quit"),
  ]);
  return Submenu.new({ text: appName, items });
}

async function sectionMenu(section: MenuSection, index: number, prefix: string): Promise<Submenu> {
  const items: Item[] = await Promise.all(section.items.map((spec) => itemFor(spec, prefix)));
  // Text fields keep cut, copy and paste (the Edit menu is the second one).
  if (index === 1) items.push(await separator(), await predefined("Cut"), await predefined("Copy"), await predefined("Paste"));
  return Submenu.new({ text: section.title, items });
}

async function windowMenu(title: string, appName: string): Promise<Submenu> {
  // Windows has no app menu: About sits at the end of the window menu.
  const items = await Promise.all(isMac ? [predefined("Minimize"), predefined("Maximize"), predefined("Fullscreen"), separator(), predefined("CloseWindow")] : [predefined("Minimize"), predefined("CloseWindow"), separator(), aboutItem(appName)]);
  return Submenu.new({ text: title, items });
}

/** Builds the menu bar and installs it for this window. */
export async function installMenu(sections: readonly MenuSection[], appName: string, windowTitle: string): Promise<void> {
  if (!hasMenu) return;
  const prefix = `${getCurrentWindow().label}.${++generation}.`;
  const own = sections.filter((s) => !s.appMenu);
  const subs = await Promise.all(own.map((s, i) => sectionMenu(s, i, prefix)));
  const extra = await Promise.all(sections.filter((s) => s.appMenu).flatMap((s) => s.items).map((spec) => itemFor(spec, prefix)));
  const items = [...(isMac ? [await appMenu(appName, extra)] : []), ...subs, await windowMenu(windowTitle, appName)];
  const menu = await Menu.new({ items });
  const previous = isMac ? await menu.setAsAppMenu() : await menu.setAsWindowMenu(getCurrentWindow());
  await previous?.close().catch(() => undefined); // may belong to another window
}

/** Calls `handler` whenever this window gets focus. */
export function onWindowFocus(handler: () => void): () => void {
  if (!hasMenu) return () => {};
  const unlisten = getCurrentWindow().onFocusChanged(({ payload: focused }) => focused && handler());
  return () => void unlisten.then((fn) => fn());
}
