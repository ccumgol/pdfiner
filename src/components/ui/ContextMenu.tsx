// The menu of the right mouse button: a list of commands at the pointer,
// with submenus. Closes on a choice, Escape, or a press anywhere else.
import { ChevronRight, Check } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Command, MenuItemSpec } from "../../state/command";
import { shortcutText } from "./IconButton";

const ICON_PX = 14;
/** Kept free between a menu and the window's edge. */
const EDGE_PX = 6;

export type MenuPoint = { readonly x: number; readonly y: number };
type Place = { readonly left: number; readonly top: number };

type ListProps = {
  items: readonly MenuItemSpec[];
  label: string;
  onClose: () => void;
  /** Submenus: back to the item that opened it. */
  onBack?: () => void;
  /** Where the list goes, given its size. */
  place: (size: DOMRect) => Place;
  /** Take the keyboard at once (a submenu opened by hovering does not). */
  takeFocus: boolean;
};

const inWindow = (at: Place, size: DOMRect): Place => ({
  left: Math.max(EDGE_PX, Math.min(at.left, window.innerWidth - size.width - EDGE_PX)),
  top: Math.max(EDGE_PX, Math.min(at.top, window.innerHeight - size.height - EDGE_PX)),
});

/** The items of this list that can be chosen (not those of an open submenu). */
const choices = (list: HTMLElement | null) => [...(list?.querySelectorAll<HTMLButtonElement>(":scope > li > button:not(:disabled)") ?? [])];

/** ↑ ↓ Home End move through the list; returns true when the key was one of them. */
function moveFocus(list: RefObject<HTMLElement | null>, key: string): boolean {
  const buttons = choices(list.current);
  const at = buttons.findIndex((b) => b === document.activeElement);
  const to = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: -1 }[key];
  if (to === undefined || buttons.length === 0) return false;
  buttons.at(to % buttons.length)?.focus();
  return true;
}

function MenuList({ items, label, onClose, onBack, place, takeFocus }: ListProps) {
  const ref = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState<Place | null>(null);
  const [open, setOpen] = useState<{ id: string; byKey: boolean } | null>(null);

  useLayoutEffect(() => {
    const size = ref.current?.getBoundingClientRect();
    if (size) setAt(inWindow(place(size), size));
    // Placed once, when it opens.
  }, []);
  // A list still hidden (not placed yet) cannot take the keyboard.
  const placed = at !== null;
  useEffect(() => {
    if (takeFocus && placed) choices(ref.current)[0]?.focus();
  }, [takeFocus, placed]);

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation(); // the app's own keys (Escape, arrows, Delete) are for the pages behind
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowLeft" && onBack) onBack();
    else if (!moveFocus(ref, e.key)) return;
    e.preventDefault();
  };

  return (
    <ul ref={ref} className="context-menu" role="menu" aria-label={label} style={at ?? { visibility: "hidden", left: 0, top: 0 }} onKeyDown={onKeyDown}>
      {items.map((item, i) =>
        item === "-" ? (
          <li key={`sep-${i}`} role="separator" />
        ) : (
          <MenuRow key={item.id} item={item} open={open?.id === item.id ? open : null} onOpen={(byKey) => setOpen(item.items && item.enabled ? { id: item.id, byKey } : null)} onShut={() => setOpen(null)} onClose={onClose} />
        ),
      )}
    </ul>
  );
}

type RowProps = {
  item: Command;
  open: { byKey: boolean } | null;
  onOpen: (byKey: boolean) => void;
  onShut: () => void;
  onClose: () => void;
};

function MenuRow({ item, open, onOpen, onShut, onClose }: RowProps) {
  const button = useRef<HTMLButtonElement>(null);
  const keys = item.keys ?? item.accel;
  /** Beside the row, on the side with room. */
  const beside = (size: DOMRect): Place => {
    const row = button.current?.getBoundingClientRect() ?? size;
    const right = row.right + size.width + EDGE_PX <= window.innerWidth;
    return { left: right ? row.right - 2 : row.left - size.width + 2, top: row.top - 5 };
  };
  const choose = () => {
    if (item.items) return onOpen(true);
    onClose();
    item.run();
  };
  return (
    <li role="none" onPointerEnter={() => onOpen(false)}>
      <button
        ref={button}
        type="button"
        role={item.checked === undefined ? "menuitem" : "menuitemcheckbox"}
        aria-checked={item.checked}
        aria-haspopup={item.items ? "menu" : undefined}
        aria-expanded={item.items ? open !== null : undefined}
        disabled={!item.enabled}
        onClick={choose}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" || !item.items) return;
          e.preventDefault();
          e.stopPropagation();
          onOpen(true);
        }}
      >
        <span className="context-check">{item.checked && <Check size={ICON_PX} aria-hidden />}</span>
        <span className="context-label">{item.label}</span>
        {keys && <kbd aria-hidden>{shortcutText(keys)}</kbd>}
        {item.items && <ChevronRight size={ICON_PX} aria-hidden />}
      </button>
      {open && item.items && (
        <MenuList
          items={item.items}
          label={item.label}
          place={beside}
          takeFocus={open.byKey}
          onClose={onClose}
          onBack={() => {
            onShut();
            button.current?.focus();
          }}
        />
      )}
    </li>
  );
}

type Props = { items: readonly MenuItemSpec[]; at: MenuPoint; label: string; onClose: () => void };

export function ContextMenu({ items, at, label, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement;
    const shut = () => close.current();
    const onPress = (e: Event) => {
      if (!(e.target instanceof Node && box.current?.contains(e.target))) shut();
    };
    /** With the focus lost (a submenu closed under it), keys still belong to the menu, not to the pages behind. */
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (box.current?.contains(document.activeElement)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") shut();
      else choices(box.current?.querySelector("ul") ?? null)[0]?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("wheel", onPress, true);
    window.addEventListener("resize", shut);
    window.addEventListener("blur", shut);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("wheel", onPress, true);
      window.removeEventListener("resize", shut);
      window.removeEventListener("blur", shut);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  return createPortal(
    <div ref={box} onContextMenu={(e) => e.preventDefault()}>
      <MenuList items={items} label={label} place={() => ({ left: at.x, top: at.y })} takeFocus onClose={onClose} />
    </div>,
    document.body,
  );
}
