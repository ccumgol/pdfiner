// Places pictures, signatures and stamps on the annotate screen's page:
// sized to a share of the page, upright as the page is shown, at a given
// point or in the middle of what is in view, and selected.
import { useRef, useState } from "react";
import type { Messages } from "../../i18n/messages";
import { fitCentered, isSideways, newMarkId, type Point } from "../../model/marks";
import type { CropRect } from "../../model/crop";
import { inkMarkFor, type Signature } from "../../model/signatures";
import type { Stamp } from "../../model/stamps";
import type { AnnotateState } from "../../state/useAnnotate";
import type { Workspace } from "../../state/useWorkspace";
import { readPicture, type Picture } from "./read-picture";

/** New pictures take at most this share of the page; signatures less. */
const PICTURE_SHARE = 0.5;
const SHARES = { signature: 0.3, stamp: 0.25 } as const;

type Size = { width: number; height: number };
export type Placeable = { readonly kind: "signature"; readonly saved: Signature } | { readonly kind: "stamp"; readonly saved: Stamp };

/** `rect` centred on `at`, moved to stay inside `area`. */
export function centredOn(rect: CropRect, at: Point, area: CropRect): CropRect {
  const into = (v: number, start: number, room: number) => Math.min(Math.max(v, start), start + Math.max(0, room));
  return {
    ...rect,
    x: into(at.x - rect.width / 2, area.x, area.width - rect.width),
    y: into(at.y - rect.height / 2, area.y, area.height - rect.height),
  };
}

/** `inView` gives the page point in the middle of what is on screen. */
export function usePlacing(ws: Workspace, st: AnnotateState, area: CropRect, t: Messages, inView: () => Point) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [signing, setSigning] = useState(false);
  const [stamping, setStamping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { rotation } = st.page;
  const fail = (e: unknown) => setError(t.pictureError(e instanceof Error ? e.message : String(e)));

  /** A page rect for something `size` large (as shown) around `at`. */
  const placeRect = (size: Size, share: number, grow: boolean, at: Point = inView()) => {
    const upright = isSideways(rotation) ? { width: size.height, height: size.width } : size;
    return centredOn(fitCentered(upright, area, share, grow), at, area);
  };
  const savedRect = (item: Placeable, at?: Point) => placeRect({ width: item.saved.aspect, height: 1 }, SHARES[item.kind], true, at);

  const placePicture = (pic: Picture, rect: CropRect, signed = false) => {
    const asset = ws.addAsset(pic.bytes, pic.mime);
    const id = newMarkId();
    st.setTool("select");
    st.add({ id, kind: "image", rect, asset, ...(rotation ? { turn: rotation } : {}), ...(signed ? { signed } : {}) });
    setError(null);
  };

  /** Puts a saved signature or stamp around `at` (the middle of the view when absent). */
  const put = (item: Placeable, at?: Point) => {
    setSigning(false);
    setStamping(false);
    const rect = savedRect(item, at);
    if (item.kind === "signature" && item.saved.kind === "ink") {
      st.setTool("select");
      const mark = inkMarkFor(item.saved, rect, rotation);
      st.add(mark);
      st.select(mark.id);
      return;
    }
    const { dataUrl } = item.saved as { dataUrl: string };
    readPicture(dataUrl).then((pic) => placePicture(pic, rect, true), fail);
  };

  /** A picture chosen in the file dialog. */
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const pic = await readPicture(file);
      placePicture(pic, placeRect(pic.size, PICTURE_SHARE, false));
    } catch (e) {
      fail(e);
    }
  };

  return {
    fileRef, signing, setSigning, stamping, setStamping, error, put, onFile,
    choosePicture: () => fileRef.current?.click(),
    /** Size of `item` as shown on the page, in points. */
    shownSize: (item: Placeable): Size => {
      const { width, height } = savedRect(item, { x: area.x, y: area.y });
      return isSideways(rotation) ? { width: height, height: width } : { width, height };
    },
  };
}

export type Placing = ReturnType<typeof usePlacing>;
