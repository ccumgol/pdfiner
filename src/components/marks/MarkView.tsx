// Draws marks in the page's unrotated space. It sits inside PageImage's
// turned, clipped box, scaled so one unit is one point, so rotation and crop
// apply for free. Shapes are SVG; text boxes are HTML so they wrap.
import type { CSSProperties } from "react";
import type { CropRect } from "../../model/crop";
import { isSideways, NOTE_SIZE, rgbToHex, type LineMark, type Mark, type NoteMark, type SignHereMark, type TextMark } from "../../model/marks";
import { textBoxLook, type TextVAlign } from "../../model/text-box";
import { SIGN_HERE_FILL, SIGN_HERE_INK, SIGN_HERE_TEXT, signHereShape } from "../../model/sign-here";
import type { Rotation } from "../../model/pages";
import { useAssets } from "./assets-context";
import { EditTextShape } from "./EditTextView";
import { extraShape } from "./ExtraShapes";
import { FieldShape } from "./FieldShape";

/** Matches the PDF reader's look of Helvetica, with Korean fallbacks. */
export const MARK_FONT = 'Helvetica, Arial, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const TEXT_LINE_HEIGHT = 1.16;
const HIGHLIGHT_OPACITY = 0.4;
const ARROW_HEAD = 4;

type Size = { width: number; height: number };

/** Size of a page-space rect as it reads when turned upright. */
const uprightSize = (r: CropRect, turn: Rotation = 0) =>
  isSideways(turn) ? { width: r.height, height: r.width } : { width: r.width, height: r.height };

/**
 * Style for a box filling page-space rect `r` whose content is turned back
 * by `turn`, so it reads upright when the page is shown turned so.
 */
export function uprightBoxStyle(r: CropRect, turn: Rotation = 0): CSSProperties {
  return {
    position: "absolute",
    left: r.x + r.width / 2,
    top: r.y + r.height / 2,
    ...uprightSize(r, turn),
    transform: `translate(-50%, -50%) rotate(${-turn}deg)`,
  };
}

function Svg({ size, children }: { size: Size; children: React.ReactNode }) {
  return (
    <svg className="mark-svg" width={size.width} height={size.height} viewBox={`0 0 ${size.width} ${size.height}`}>
      {children}
    </svg>
  );
}

function ArrowShape({ m }: { m: LineMark }) {
  const angle = Math.atan2(m.to.y - m.from.y, m.to.x - m.from.x);
  const len = ARROW_HEAD * Math.max(2, m.width * 1.5);
  const wing = (side: 1 | -1) => ({
    x: m.to.x - len * Math.cos(angle + (side * Math.PI) / 6),
    y: m.to.y - len * Math.sin(angle + (side * Math.PI) / 6),
  });
  const [a, b] = [wing(1), wing(-1)];
  const stroke = rgbToHex(m.color);
  return (
    <g stroke={stroke} strokeWidth={m.width} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <line x1={m.from.x} y1={m.from.y} x2={m.to.x} y2={m.to.y} />
      <polyline points={`${a.x},${a.y} ${m.to.x},${m.to.y} ${b.x},${b.y}`} />
    </g>
  );
}

function NoteIcon({ m }: { m: NoteMark }) {
  const { x, y } = m.at;
  const s = NOTE_SIZE;
  return (
    <g>
      <rect x={x} y={y} width={s} height={s} rx={2} fill="#ffd84d" stroke="#b08a00" strokeWidth={1} />
      {[0.3, 0.5, 0.7].map((f) => (
        <line key={f} x1={x + s * 0.2} y1={y + s * f} x2={x + s * 0.8} y2={y + s * f} stroke="#806400" strokeWidth={1} />
      ))}
    </g>
  );
}

/** The yellow flag, drawn upright and turned back with the page. */
function SignHereFlag({ m }: { m: SignHereMark }) {
  const size = uprightSize(m.rect, m.turn);
  const shape = signHereShape(size);
  const cx = m.rect.x + m.rect.width / 2;
  const cy = m.rect.y + m.rect.height / 2;
  const x0 = cx - size.width / 2;
  const y0 = cy - size.height / 2;
  const ink = rgbToHex(SIGN_HERE_INK);
  return (
    <g transform={`${m.turn ? `rotate(${-m.turn} ${cx} ${cy}) ` : ""}translate(${x0} ${y0})`}>
      <polygon points={shape.outline.map((p) => `${p.x},${p.y}`).join(" ")} fill={rgbToHex(SIGN_HERE_FILL)} stroke={ink} strokeWidth={0.75} />
      <text x={shape.textX} y={shape.baseline} fontSize={shape.fontSize} fontWeight="bold" fontFamily={MARK_FONT} fill={ink}>
        {SIGN_HERE_TEXT}
      </text>
    </g>
  );
}

function ShapeOf({ m, url }: { m: Mark; url?: string }) {
  const extra = extraShape(m);
  if (extra !== undefined) return extra;
  switch (m.kind) {
    case "whiteout":
      return <rect {...m.rect} fill="#fff" />;
    case "rect":
    case "ellipse": {
      const paint = { stroke: rgbToHex(m.color), strokeWidth: m.width, fill: m.fill ? rgbToHex(m.fill) : "none" };
      const { x, y, width, height } = m.rect;
      return m.kind === "rect" ? (
        <rect x={x} y={y} width={width} height={height} rx={m.radius} {...paint} />
      ) : (
        <ellipse cx={x + width / 2} cy={y + height / 2} rx={width / 2} ry={height / 2} {...paint} />
      );
    }
    case "line":
      return <line x1={m.from.x} y1={m.from.y} x2={m.to.x} y2={m.to.y} stroke={rgbToHex(m.color)} strokeWidth={m.width} strokeLinecap="round" />;
    case "arrow":
      return <ArrowShape m={m} />;
    case "highlight":
      return <rect {...m.rect} fill={rgbToHex(m.color)} opacity={HIGHLIGHT_OPACITY} style={{ mixBlendMode: "multiply" }} />;
    case "note":
      return <NoteIcon m={m} />;
    case "ink":
      return (
        <g stroke={rgbToHex(m.color)} strokeWidth={m.width} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {m.strokes.map((s, i) => (
            <polyline key={i} points={s.map((p) => `${p.x},${p.y}`).join(" ")} />
          ))}
        </g>
      );
    case "image": {
      if (!url) return null;
      const size = uprightSize(m.rect, m.turn);
      const cx = m.rect.x + m.rect.width / 2;
      const cy = m.rect.y + m.rect.height / 2;
      return (
        <image
          href={url}
          x={cx - size.width / 2}
          y={cy - size.height / 2}
          {...size}
          preserveAspectRatio="none"
          transform={m.turn ? `rotate(${-m.turn} ${cx} ${cy})` : undefined}
        />
      );
    }
    case "signhere":
      return <SignHereFlag m={m} />;
    case "field":
      return <FieldShape m={m} />;
    case "erase":
      return (
        <g stroke="#fff" strokeWidth={m.width} fill="none" strokeLinecap="round" strokeLinejoin="round">
          {m.strokes.map((s, i) => (
            <polyline key={i} points={(s.length === 1 ? [s[0], s[0]] : s).map((p) => `${p.x},${p.y}`).join(" ")} />
          ))}
        </g>
      );
    default:
      return null;
  }
}

/**
 * Inner padding of a callout's text, in points. Matches the saved file: the
 * appearance mupdf writes for a FreeText callout puts the text about 2pt
 * inside a 1pt border, and its inner box (/RD) moves the border too, so
 * the file cannot have more room; the screen follows the file.
 */
export const CALLOUT_PAD = 2;

const JUSTIFY: Readonly<Record<TextVAlign, CSSProperties["justifyContent"]>> = { top: "flex-start", middle: "center", bottom: "flex-end" };

/** Background, margin and text placement of a text box, as CSS (also used by its editor). */
export function textBoxStyle(m: TextMark, editing = false): CSSProperties {
  const look = textBoxLook(m);
  return {
    boxSizing: "border-box",
    padding: look.padding,
    textAlign: look.align,
    ...(look.fill ? { background: rgbToHex(look.fill) } : {}),
    // A textarea cannot sit its text lower, so the editor keeps it at the top.
    ...(editing ? {} : { justifyContent: JUSTIFY[look.valign] }),
  };
}

/** One mark. `hidden` keeps its place but draws nothing (while it is edited). */
export function MarkShape({ mark, size, hidden }: { mark: Mark; size: Size; hidden?: boolean }) {
  const assets = useAssets();
  if (hidden) return null;
  if (mark.kind === "edittext") return <EditTextShape m={mark} />;
  if (mark.kind === "text") {
    const style: CSSProperties = {
      ...uprightBoxStyle(mark.rect, mark.turn),
      ...textBoxStyle(mark),
      fontSize: mark.size,
      lineHeight: TEXT_LINE_HEIGHT,
      color: rgbToHex(mark.color),
      fontFamily: MARK_FONT,
    };
    return (
      <div className="mark-text mark-text-box" style={style}>
        <span>{mark.text}</span>
      </div>
    );
  }
  const url = mark.kind === "image" ? assets.get(mark.asset)?.url : undefined;
  const svg = (
    <Svg size={size}>
      <ShapeOf m={mark} url={url} />
    </Svg>
  );
  if (mark.kind !== "callout") return svg;
  const text: CSSProperties = {
    ...uprightBoxStyle(mark.rect),
    padding: CALLOUT_PAD,
    boxSizing: "border-box",
    fontSize: mark.size,
    lineHeight: TEXT_LINE_HEIGHT,
    color: rgbToHex(mark.color),
    fontFamily: MARK_FONT,
  };
  return (
    <>
      {svg}
      <div className="mark-text" style={text}>{mark.text}</div>
    </>
  );
}

/** All of a page's marks, read-only (thumbnails, stage). */
export function MarkView({ marks, size }: { marks: readonly Mark[]; size: Size }) {
  return (
    <>
      {marks.map((m) => (
        <MarkShape key={m.id} mark={m} size={size} />
      ))}
    </>
  );
}
