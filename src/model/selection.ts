// Thumbnail selection, following Finder/Explorer conventions:
// click = select one, Cmd/Ctrl+click = toggle, Shift+click = range from anchor.

export type Selection = { readonly keys: ReadonlySet<string>; readonly anchor: string | null };

export const emptySelection: Selection = { keys: new Set(), anchor: null };

export type ClickMods = { toggle: boolean; range: boolean };

export function clickSelect(
  sel: Selection,
  order: readonly string[],
  key: string,
  mods: ClickMods,
): Selection {
  if (mods.range && sel.anchor !== null) {
    const a = order.indexOf(sel.anchor);
    const b = order.indexOf(key);
    if (a >= 0 && b >= 0) {
      const [from, to] = a < b ? [a, b] : [b, a];
      return { keys: new Set(order.slice(from, to + 1)), anchor: sel.anchor };
    }
  }
  if (mods.toggle) {
    const keys = new Set(sel.keys);
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    return { keys, anchor: key };
  }
  return { keys: new Set([key]), anchor: key };
}

export const selectAll = (order: readonly string[]): Selection => ({
  keys: new Set(order),
  anchor: order[0] ?? null,
});

/** Drops keys that no longer exist (after delete or undo). */
export function pruneSelection(sel: Selection, order: readonly string[]): Selection {
  const present = new Set(order);
  const keys = new Set([...sel.keys].filter((k) => present.has(k)));
  const anchor = sel.anchor !== null && present.has(sel.anchor) ? sel.anchor : null;
  return keys.size === sel.keys.size && anchor === sel.anchor ? sel : { keys, anchor };
}

/** Selected keys in list order. */
export const selectedInOrder = (sel: Selection, order: readonly string[]): string[] =>
  order.filter((k) => sel.keys.has(k));

/**
 * Where inserted pages go: the page they go before, so they land right after
 * the last selected page; null (the end) when nothing is selected.
 */
export function insertBefore(sel: Selection, order: readonly string[]): string | null {
  const last = order.reduce((at, key, i) => (sel.keys.has(key) ? i : at), -1);
  return last < 0 ? null : (order[last + 1] ?? null);
}
