// A saved signature as a small picture.
import type { Signature } from "../../model/signatures";

const PREVIEW = { width: 120, height: 44 };

export function SignaturePreview({ sig }: { sig: Signature }) {
  if (sig.kind === "image") return <img src={sig.dataUrl} alt="" className="sig-preview" draggable={false} />;
  const h = PREVIEW.height;
  const w = Math.min(PREVIEW.width, h * sig.aspect);
  return (
    <svg className="sig-preview" width={w} height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      {sig.strokes.map((s, i) => (
        <polyline key={i} points={s.map((p) => `${p.x * w},${p.y * h}`).join(" ")} fill="none" stroke="#14205a" strokeWidth={1.5} strokeLinecap="round" />
      ))}
    </svg>
  );
}
