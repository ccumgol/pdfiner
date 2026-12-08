// Picks a signature: a saved one, a new one drawn with the mouse or pen, or
// a picture. Signatures are kept only on this computer (localStorage).
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { useMessages } from "../../i18n/context";
import type { Point } from "../../model/marks";
import {
  loadSignatures,
  signatureFromStrokes,
  storeSignatures,
  withoutSignature,
  withSignature,
  type Signature,
} from "../../model/signatures";

const PAD = { width: 420, height: 150 };
const PREVIEW = { width: 120, height: 44 };

type Props = { open: boolean; onCancel: () => void; onPick: (sig: Signature) => void; onPicture: () => void };

function SignaturePreview({ sig }: { sig: Signature }) {
  if (sig.kind === "image") return <img src={sig.dataUrl} alt="" className="sig-preview" />;
  const h = PREVIEW.height;
  const w = Math.min(PREVIEW.width, h * sig.aspect);
  return (
    <svg className="sig-preview" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {sig.strokes.map((s, i) => (
        <polyline key={i} points={s.map((p) => `${p.x * w},${p.y * h}`).join(" ")} fill="none" stroke="#14205a" strokeWidth={1.5} strokeLinecap="round" />
      ))}
    </svg>
  );
}

function DrawPad({ strokes, onChange }: { strokes: Point[][]; onChange: (s: Point[][]) => void }) {
  const drawing = useRef(false);
  const at = (e: ReactPointerEvent<SVGSVGElement>): Point => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  return (
    <svg
      className="sig-pad"
      width={PAD.width}
      height={PAD.height}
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

export function SignatureDialog({ open, onCancel, onPick, onPicture }: Props) {
  const t = useMessages();
  const ref = useRef<HTMLDialogElement>(null);
  const [saved, setSaved] = useState<Signature[]>(() => loadSignatures(localStorage));
  const [strokes, setStrokes] = useState<Point[][]>([]);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const [notSaved, setNotSaved] = useState(false);
  const update = (list: Signature[]) => {
    setSaved(list);
    setNotSaved(!storeSignatures(localStorage, list));
  };
  const drawn = signatureFromStrokes(strokes);

  return (
    <dialog ref={ref} className="split-dialog sig-dialog" onCancel={onCancel} onClose={onCancel}>
      <h2>{t.signatureTitle}</h2>
      <h3>{t.signatureSaved}</h3>
      {saved.length === 0 && <p className="muted">{t.signatureNone}</p>}
      <ul className="sig-list">
        {saved.map((sig) => (
          <li key={sig.id}>
            <SignaturePreview sig={sig} />
            <button type="button" onClick={() => onPick(sig)}>{t.signatureUse}</button>
            <button type="button" onClick={() => update(withoutSignature(saved, sig.id))}>{t.signatureRemove}</button>
          </li>
        ))}
      </ul>
      <h3>{t.signatureDraw}</h3>
      <DrawPad strokes={strokes} onChange={setStrokes} />
      <p className="muted">{t.signatureLocal}</p>
      {notSaved && <p className="status status-error" role="alert">{t.signatureNotSaved}</p>}
      <div className="dialog-actions">
        <button type="button" onClick={onPicture}>{t.signatureImage}</button>
        <span className="spacer" />
        <button type="button" onClick={() => setStrokes([])} disabled={strokes.length === 0}>{t.signatureClear}</button>
        <button type="button" onClick={onCancel}>{t.signatureCancel}</button>
        <button
          type="button"
          disabled={!drawn}
          onClick={() => {
            if (!drawn) return;
            update(withSignature(saved, drawn));
            setStrokes([]);
            onPick(drawn);
          }}
        >
          {t.signatureSave}
        </button>
      </div>
    </dialog>
  );
}
