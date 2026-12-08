// Places pictures, signatures and stamps on the annotate screen's page: centred,
// sized to a share of the page, upright as the page is shown, and selected.
import { useRef, useState } from "react";
import type { Messages } from "../../i18n/messages";
import { fitCentered, isSideways, newMarkId } from "../../model/marks";
import type { CropRect } from "../../model/crop";
import { inkMarkFor, loadSignatures, storeSignatures, withSignature, type Signature } from "../../model/signatures";
import type { Stamp } from "../../model/stamps";
import type { AnnotateState } from "../../state/useAnnotate";
import type { Workspace } from "../../state/useWorkspace";
import { readPicture, type Picture } from "./read-picture";

/** New pictures take at most this share of the page; signatures less. */
const PICTURE_SHARE = 0.5;
const SIGNATURE_SHARE = 0.3;
const STAMP_SHARE = 0.25;

type Size = { width: number; height: number };

export function usePlacing(ws: Workspace, st: AnnotateState, area: CropRect, t: Messages) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pictureFor = useRef<"image" | "signature">("image");
  const [signing, setSigning] = useState(false);
  const [stamping, setStamping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { rotation } = st.page;

  /** A rect for something `size` large (as shown), centred on the shown page. */
  const placeRect = (size: Size, share: number, grow = false) => {
    const upright = isSideways(rotation) ? { width: size.height, height: size.width } : size;
    return fitCentered(upright, area, share, grow);
  };

  const placePicture = (pic: Picture, share: number) => {
    const asset = ws.addAsset(pic.bytes, pic.mime);
    const id = newMarkId();
    st.add({ id, kind: "image", rect: placeRect(pic.size, share), asset, ...(rotation ? { turn: rotation } : {}) });
    st.setTool("select");
    st.select(id);
  };

  const placeSignature = (sig: Signature) => {
    setSigning(false);
    if (sig.kind === "image") {
      void readPicture(sig.dataUrl)
        .then((pic) => placePicture(pic, SIGNATURE_SHARE))
        .catch((e: unknown) => setError(t.pictureError(e instanceof Error ? e.message : String(e))));
      return;
    }
    const mark = inkMarkFor(sig, placeRect({ width: sig.aspect, height: 1 }, SIGNATURE_SHARE, true), rotation);
    st.add(mark);
    st.setTool("select");
    st.select(mark.id);
  };

  const placeStamp = (stamp: Stamp) => {
    setStamping(false);
    void readPicture(stamp.dataUrl)
      .then((pic) => {
        placePicture(pic, STAMP_SHARE);
        setError(null);
      })
      .catch((e: unknown) => setError(t.pictureError(e instanceof Error ? e.message : String(e))));
  };

  /** A picture chosen in the file dialog, as a picture or a new signature. */
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const pic = await readPicture(file);
      if (pictureFor.current === "image") {
        placePicture(pic, PICTURE_SHARE);
        setError(null);
        return;
      }
      const saved: Signature = { id: newMarkId(), kind: "image", dataUrl: pic.dataUrl, aspect: pic.size.width / pic.size.height };
      const kept = storeSignatures(localStorage, withSignature(loadSignatures(localStorage), saved));
      setSigning(false);
      placePicture(pic, SIGNATURE_SHARE);
      setError(kept ? null : t.signatureNotSaved);
    } catch (e) {
      setError(t.pictureError(e instanceof Error ? e.message : String(e)));
    }
  };

  const choosePicture = (forWhat: "image" | "signature") => {
    pictureFor.current = forWhat;
    fileRef.current?.click();
  };

  return { fileRef, signing, setSigning, stamping, setStamping, error, placeSignature, placeStamp, onFile, choosePicture };
}
