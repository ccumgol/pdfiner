// Wraps the signature and stamp buttons with their saved ones, and shows the
// one being carried to the page at the size it will have there.
import type { PointerEvent, ReactElement } from "react";
import { useMessages } from "../../i18n/context";
import type { MarkTool } from "../../i18n/marks-messages";
import { signatureList, stampList, useSavedList } from "../../state/saved-lists";
import { QuickPick, type QuickItem } from "./QuickPick";
import { SignaturePreview } from "./SignaturePreview";
import type { Carried } from "./useCarry";
import type { Placeable, Placing } from "./usePlacing";

type Options = {
  place: Placing;
  carrying: boolean;
  press: (item: Placeable, e: PointerEvent) => void;
};

/** Gives `withSaved` for ToolButtons. */
export function useSavedPicks({ place, carrying, press }: Options) {
  const t = useMessages();
  const signatures = useSavedList(signatureList);
  const stamps = useSavedList(stampList);

  const pick = (tool: MarkTool, all: readonly Placeable[], items: readonly QuickItem[], onManage: () => void, button: ReactElement) => {
    const withId = (id: string, run: (item: Placeable) => void) => {
      const item = all.find((x) => x.saved.id === id);
      if (item) run(item);
    };
    return (
      <QuickPick
        key={tool}
        title={t.quickPick(t.markTools[tool])}
        items={items}
        hidden={carrying}
        onPress={(id, e) => withId(id, (item) => press(item, e))}
        onChoose={(id) => withId(id, (item) => place.put(item))}
        onManage={onManage}
      >
        {button}
      </QuickPick>
    );
  };

  return (tool: MarkTool, button: ReactElement): ReactElement => {
    if (tool === "signature") {
      const items = signatures.map((s, i) => ({ id: s.id, name: `${t.markTools.signature} ${i + 1}`, preview: <SignaturePreview sig={s} /> }));
      return pick(tool, signatures.map((saved) => ({ kind: "signature", saved })), items, () => place.setSigning(true), button);
    }
    if (tool === "stamp") {
      const items = stamps.map((s) => ({
        id: s.id, name: s.name, preview: <><img src={s.dataUrl} alt="" className="stamp-preview" draggable={false} /><span className="quick-name">{s.name}</span></>,
      }));
      return pick(tool, stamps.map((saved) => ({ kind: "stamp", saved })), items, () => place.setStamping(true), button);
    }
    return button;
  };
}

/** The carried signature or stamp under the pointer. */
export function CarriedGhost({ carried, size }: { carried: Carried<Placeable>; size: { width: number; height: number } }) {
  const { item, x, y } = carried;
  return (
    <div className="carried" style={{ left: x - size.width / 2, top: y - size.height / 2, ...size }} aria-hidden>
      {item.kind === "signature" ? <SignaturePreview sig={item.saved} /> : <img src={item.saved.dataUrl} alt="" draggable={false} />}
    </div>
  );
}
