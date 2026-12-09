// The bar under the main toolbar that holds the tool bar of the document in
// use (annotate tools, and in split view the view options). In split view
// only the active side puts its bar there, so the window has one tool row.
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** The element of the top bar (null until it is mounted). */
export const TopBarContext = createContext<HTMLElement | null>(null);
/** Whether this document pane is the one in use (always true outside split view). */
export const PaneActiveContext = createContext(true);

export function InTopBar({ children }: { children: ReactNode }) {
  const slot = useContext(TopBarContext);
  const active = useContext(PaneActiveContext);
  if (!slot || !active) return null;
  return createPortal(children, slot);
}
