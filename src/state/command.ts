// A command as menus show it: the native menu bar (platform/menu.ts) and
// the menu of the right mouse button (components/ui/ContextMenu.tsx).
export type Command = {
  readonly id: string;
  readonly label: string;
  readonly accel?: string;
  /** Keys that do the same but are not the menu bar's to take (⌘C also copies text). */
  readonly keys?: string;
  readonly enabled: boolean;
  /** Present for check items. */
  readonly checked?: boolean;
  readonly run: () => void;
  /** Present for a submenu: its own commands ("run" does nothing). */
  readonly items?: readonly MenuItemSpec[];
};
export type MenuItemSpec = Command | "-";

/** Every command of the menus, also those in submenus. */
export const allCommands = (items: readonly MenuItemSpec[]): Command[] =>
  items.flatMap((i) => (i === "-" ? [] : [i, ...allCommands(i.items ?? [])]));

export const cmd = (id: string, label: string, run: () => void, enabled = true, accel?: string): Command => ({ id, label, run, enabled, accel });

export const check = (id: string, label: string, checked: boolean, run: () => void, enabled = true, accel?: string): Command => ({
  ...cmd(id, label, run, enabled, accel),
  checked,
});

export const submenu = (id: string, label: string, items: readonly MenuItemSpec[], enabled = true): Command => ({
  ...cmd(id, label, () => undefined, enabled),
  items,
});
