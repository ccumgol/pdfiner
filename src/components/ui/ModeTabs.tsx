// The top bar's mode switch (menubar-kit PLAYBOOK §2): which big task this
// window is doing. The current mode is the raised segment and never greys out;
// picking another one lets the open tool finish first (useDocument.setMode).
import { Crop, Files, PenLine, WandSparkles, type LucideIcon } from "lucide-react";
import { useMessages } from "../../i18n/context";
import type { Mode } from "../../state/useDocument";
import { shortcutText } from "./IconButton";

const ICON_PX = 16;

type Tab = { mode: Mode; icon: LucideIcon; label: string; hint: string; shortcut?: string; needsPages: boolean };

type Props = {
  mode: Mode;
  hasPages: boolean;
  /** A file is being read or written: switching waits. */
  busy: boolean;
  onMode: (mode: Mode) => void;
};

export function ModeTabs({ mode, hasPages, busy, onMode }: Props) {
  const t = useMessages();
  const tabs: readonly Tab[] = [
    { mode: "pages", icon: Files, label: t.modePages, hint: t.modePagesHint, needsPages: false },
    { mode: "annotate", icon: PenLine, label: t.modeAnnotate, hint: t.tips.annotate, shortcut: "CmdOrCtrl+Shift+A", needsPages: true },
    { mode: "crop", icon: Crop, label: t.modeCrop, hint: t.tips.crop, shortcut: "CmdOrCtrl+K", needsPages: true },
    { mode: "wizard", icon: WandSparkles, label: t.modeWizard, hint: t.tips.wizard, needsPages: false },
  ];
  return (
    <div className="mode-tabs" role="group" aria-label={t.modeTabs}>
      {tabs.map(({ mode: tabMode, icon: Icon, label, hint, shortcut, needsPages }) => {
        const current = tabMode === mode;
        const tip = shortcut ? `${hint} (${shortcutText(shortcut)})` : hint;
        return (
          <button
            key={tabMode}
            type="button"
            className="mode-tab"
            aria-pressed={current}
            data-tip={tip}
            disabled={!current && (busy || (needsPages && !hasPages))}
            onClick={() => onMode(tabMode)}
          >
            <Icon size={ICON_PX} strokeWidth={1.75} aria-hidden />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
