// The tool buttons of the annotate bar: the person's own tools first (chosen
// with the star), then all tools in groups.
import { Star } from "lucide-react";
import { useState, type ReactElement } from "react";
import { useMessages } from "../../i18n/context";
import type { MarkTool } from "../../i18n/marks-messages";
import { toggleFav } from "../../model/fav-tools";
import { favToolList, useSavedList } from "../../state/saved-lists";
import { IconButton } from "../ui/IconButton";
import { TOOL_ICONS } from "./tool-icons";

/** Tools in groups: pick and type, add things, hide things, draw, point out, make forms. */
const TOOL_GROUPS: readonly (readonly MarkTool[])[] = [
  ["form", "select", "edittext", "text", "callout", "note"],
  ["image", "signature", "stamp", "signhere"],
  ["whiteout", "paper", "erase", "mosaic"],
  ["highlight", "marker", "ink", "rect", "roundrect", "ellipse", "line", "arrow", "bigarrow", "elbow"],
  ["badge", "spotlight", "magnifier"],
  ["field"],
];

type Props = {
  tool: MarkTool;
  onPick: (tool: MarkTool) => void;
  /** The page's document has form fields (shows the form tool). */
  hasForm: boolean;
  /** Puts the saved signatures or stamps under their button. */
  withSaved: (tool: MarkTool, button: ReactElement) => ReactElement;
};

export function ToolButtons({ tool: current, onPick, hasForm, withSaved }: Props) {
  const t = useMessages();
  const favs = useSavedList(favToolList);
  const [choosing, setChoosing] = useState(false);
  const usable = (tools: readonly MarkTool[]) => tools.filter((x) => x !== "form" || hasForm);

  const button = (tool: MarkTool) => {
    const chosen = choosing && favs.includes(tool);
    const icon = (
      <IconButton
        key={tool}
        icon={TOOL_ICONS[tool]}
        label={t.markTools[tool]}
        pressed={choosing ? chosen : current === tool}
        className={choosing ? "choosing" : ""}
        onClick={() => (choosing ? favToolList.set(toggleFav(favs, tool)) : onPick(tool))}
      />
    );
    return choosing ? icon : withSaved(tool, icon);
  };

  return (
    <>
      <span className="tool-group fav-tools" role="group" aria-label={t.favTools}>
        <IconButton icon={Star} label={t.favEdit} hint={t.favEditHint} pressed={choosing} onClick={() => setChoosing((on) => !on)} />
        {usable(favs).map(button)}
      </span>
      {choosing && <span className="fav-note" role="status">{t.favEditDone}</span>}
      {TOOL_GROUPS.map((group, g) => (
        <span key={g} className="tool-group">{usable(group).map(button)}</span>
      ))}
    </>
  );
}
