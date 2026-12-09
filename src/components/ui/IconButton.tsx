// A button shown as an icon, with its name in a tooltip (see Tooltip.tsx).
// The name is also written next to the icon when `showLabel` is set, or when
// the user turned on "Show Button Names".
import type { LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { useShowLabels } from "./labels";

const ICON_PX = 16;
const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);

/** "CmdOrCtrl+Shift+Z" as the platform writes it: "⇧⌘Z" on a Mac, "Ctrl+Shift+Z" elsewhere. */
export function shortcutText(accel: string, mac = isMac): string {
  if (!mac) return accel.replace("CmdOrCtrl", "Ctrl");
  const keys = accel.split("+");
  const key = keys.pop() ?? "";
  const symbols: Record<string, string> = { CmdOrCtrl: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };
  const order = ["Ctrl", "Alt", "Shift", "CmdOrCtrl"];
  return [...order.filter((k) => keys.includes(k)).map((k) => symbols[k]), key].join("");
}

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "title"> & {
  icon: LucideIcon;
  label: string;
  /** Tauri accelerator form, e.g. "CmdOrCtrl+S"; shown in the tooltip. */
  shortcut?: string;
  /** Always write the name (main commands), whatever the setting says. */
  showLabel?: boolean;
  /** Toggle buttons: shown pressed. */
  pressed?: boolean;
  /** A longer explanation for the tooltip, in place of the name. */
  hint?: string;
};

export function IconButton({ icon: Icon, label, shortcut, showLabel, pressed, hint, className = "", ...rest }: Props) {
  const named = useShowLabels() || showLabel;
  const name = hint ?? label;
  const tip = shortcut ? `${name} (${shortcutText(shortcut)})` : name;
  const classes = ["icon-button", named ? "with-label" : "", pressed ? "active" : "", className].filter(Boolean).join(" ");
  return (
    <button type="button" {...rest} className={classes} aria-label={label} aria-pressed={pressed} data-tip={tip}>
      <Icon size={ICON_PX} strokeWidth={1.75} aria-hidden />
      {named && <span className="icon-button-label">{label}</span>}
    </button>
  );
}
