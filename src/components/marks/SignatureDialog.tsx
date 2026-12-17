// Picks a signature: a saved one, a new one drawn with the mouse, a finger or a pen,
// or one from a picture (whose background can be removed). Signatures are kept only on this device (localStorage).
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMessages } from "../../i18n/context";
import { newMarkId, type Point } from "../../model/marks";
import { padPoint, signatureFromStrokes, withoutSignature, withSignature, type Signature } from "../../model/signatures";
import { signatureList, useSavedList } from "../../state/saved-lists";
import { useModal } from "../useModal";
import { PictureDraftView, PictureFileButton } from "./PictureDraftView";
import { SignaturePreview } from "./SignaturePreview";
import { usePictureDraft } from "./usePictureDraft";

const PAD = { width: 420, height: 150 };

type Props = { open: boolean; onCancel: () => void; onPick: (sig: Signature) => void };

function DrawPad({ strokes, onChange }: { strokes: Point[][]; onChange: (s: Point[][]) => void }) {
  const drawing = useRef(false);
  // A narrow screen shows the pad smaller: points stay in the pad's own units.
  const at = (e: ReactPointerEvent<SVGSVGElement>): Point =>
    padPoint({ x: e.clientX, y: e.clientY }, e.currentTarget.getBoundingClientRect(), PAD);
  return (
    <svg
      className="sig-pad"
      width={PAD.width}
      height={PAD.height}
      viewBox={`0 0 ${PAD.width} ${PAD.height}`}
      onPointerDown={(e) => {
        drawing.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        onChange([...strokes, [at(e)]]);
      }}
      onPointerMove={(e) => {
        if (!drawing.current || strokes.length === 0) return;
        onChange([...strokes.slice(0, -1), [...strokes[strokes.length - 1], at(e)]]);
      }}
      onPointerUp={() => (drawing.current = false)}
    >
      {strokes.map((s, i) => (
        <polyline key={i} points={s.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="#14205a" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}

export function SignatureDialog({ open, onCancel, onPick }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  const saved = useSavedList(signatureList);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [notSaved, setNotSaved] = useState(false);
  const draft = usePictureDraft(t.pictureError);

  const update = (list: Signature[]) => setNotSaved(!signatureList.set(list));
  const reset = () => {
    setStrokes([]);
    draft.choose(null);
  };
  const cancel = () => {
    reset();
    onCancel();
  };
  const made: Signature | null = draft.file
    ? draft.picture && { id: newMarkId(), kind: "image", ...draft.picture }
    : signatureFromStrokes(strokes);

  return (
    <dialog ref={ref} className="split-dialog sig-dialog" onCancel={cancel} onClose={cancel}>
      <h2>{t.signatureTitle}</h2>
      <h3>{t.signatureSaved}</h3>
      {saved.length === 0 && <p className="muted">{t.signatureNone}</p>}
      <ul className="sig-list">
        {saved.map((sig) => (
          <li key={sig.id}>
            <SignaturePreview sig={sig} />
            <button type="button" onClick={() => { reset(); onPick(sig); }}>{t.signatureUse}</button>
            <button type="button" onClick={() => update(withoutSignature(saved, sig.id))}>{t.signatureRemove}</button>
          </li>
        ))}
      </ul>
      <h3>{draft.file ? t.signatureFromPicture : t.signatureDraw}</h3>
      {draft.file ? <PictureDraftView draft={draft} /> : <DrawPad strokes={strokes} onChange={setStrokes} />}
      {!draft.file && <p className="muted small upright-phone-only">{t.signatureTurnHint}</p>}
      <p className="muted">{t.signatureLocal}</p>
      {notSaved && <p className="status status-error" role="alert">{t.signatureNotSaved}</p>}
      <div className="dialog-actions">
        <PictureFileButton label={draft.file ? t.pictureOther : t.signatureImage} onFile={draft.choose} />
        <span className="spacer" />
        <button type="button" onClick={reset} disabled={strokes.length === 0 && !draft.file}>{t.signatureClear}</button>
        <button type="button" onClick={cancel}>{t.signatureCancel}</button>
        <button
          type="button"
          className="primary"
          disabled={!made}
          onClick={() => {
            if (!made) return;
            update(withSignature(saved, made));
            reset();
            onPick(made);
          }}
        >
          {t.signatureSave}
        </button>
      </div>
    </dialog>
  );
}
