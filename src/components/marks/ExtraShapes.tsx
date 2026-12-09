// SVG for the marks brought over from ReMarkup: bold and bent arrows, number
// badges, callouts, pen kinds, the content eraser, mosaic, spotlight and
// magnifier. Drawn in page space (points), like MarkView.
import type { ReactNode } from "react";
import type { CropRect } from "../../model/crop";
import {
  rgbToHex,
  type BadgeMark,
  type CalloutMark,
  type ElbowMark,
  type InkMark,
  type MagnifierMark,
  type Mark,
  type MosaicMark,
  type Point,
  type SpotlightMark,
} from "../../model/marks";
import { arrowWings, bigArrowOutline, brushOutline, calloutLine, elbowPoints, penLook } from "../../model/shapes";
import { usePagePicture, type PagePicture } from "./page-picture";

const SPOTLIGHT_DIM = 0.45;
const BADGE_FONT_SHARE = 0.55;
const MISSING_PICTURE = "#bbb";

const pointsAttr = (pts: readonly Point[]) => pts.map((p) => `${p.x},${p.y}`).join(" ");

function Elbow({ m }: { m: ElbowMark }) {
  const pts = elbowPoints(m.from, m.to);
  const [a, b] = arrowWings(pts[1], pts[2], m.width);
  return (
    <g stroke={rgbToHex(m.color)} strokeWidth={m.width} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <polyline points={pointsAttr(pts)} />
      <polyline points={pointsAttr([a, pts[2], b])} />
    </g>
  );
}

function Badge({ m }: { m: BadgeMark }) {
  const { x, y, width, height } = m.rect;
  return (
    <g>
      <ellipse cx={x + width / 2} cy={y + height / 2} rx={width / 2} ry={height / 2} fill={rgbToHex(m.color)} />
      <text
        x={x + width / 2}
        y={y + height / 2}
        fontSize={width * BADGE_FONT_SHARE}
        fontWeight="bold"
        fontFamily="Helvetica, Arial, sans-serif"
        fill="#fff"
        textAnchor="middle"
        dominantBaseline="central"
      >
        {m.number}
      </text>
    </g>
  );
}

/** The callout's box and pointer line; its text is HTML (see MarkView). */
function CalloutFrame({ m }: { m: CalloutMark }) {
  const color = rgbToHex(m.color);
  const line = calloutLine(m.rect, m.anchor);
  const wings = line && arrowWings(line[1], line[0], 1);
  return (
    <g stroke={color} strokeWidth={1} fill="none">
      <rect {...m.rect} fill="#fff" fillOpacity={0.9} />
      {line && <line x1={line[0].x} y1={line[0].y} x2={line[1].x} y2={line[1].y} />}
      {wings && <polyline points={pointsAttr([wings[0], m.anchor, wings[1]])} />}
    </g>
  );
}

function PenStrokes({ m }: { m: InkMark }) {
  const look = penLook(m.pen, m.width);
  const color = rgbToHex(m.color);
  const style = look.multiply ? { mixBlendMode: "multiply" as const } : undefined;
  if (m.pen === "brush") {
    return (
      <g fill={color} opacity={look.opacity}>
        {m.strokes.map((s, i) => <polygon key={i} points={pointsAttr(brushOutline(s, look.width))} />)}
      </g>
    );
  }
  return (
    <g stroke={color} strokeWidth={look.width} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={look.opacity} style={style}>
      {m.strokes.map((s, i) => <polyline key={i} points={pointsAttr(s.length === 1 ? [s[0], s[0]] : s)} />)}
    </g>
  );
}

/** The page picture as drawn under the marks, clipped to `rect`, with an optional filter. */
type PictureProps = { id: string; picture: PagePicture; rect: CropRect; round?: boolean; filter?: ReactNode; transform?: string };

function PictureIn({ id, picture, rect, round, filter, transform }: PictureProps) {
  const cx = picture.width / 2;
  const cy = picture.height / 2;
  return (
    <>
      <defs>
        <clipPath id={`clip-${id}`}>{round ? <ellipse cx={rect.x + rect.width / 2} cy={rect.y + rect.height / 2} rx={rect.width / 2} ry={rect.height / 2} /> : <rect {...rect} />}</clipPath>
        {filter}
      </defs>
      <g clipPath={`url(#clip-${id})`}>
        <rect {...rect} fill="#fff" />
        <g filter={filter ? `url(#fx-${id})` : undefined}>
          <g transform={transform}>
            <image href={picture.url ?? ""} width={picture.width} height={picture.height} preserveAspectRatio="none" transform={picture.skew ? `rotate(${picture.skew} ${cx} ${cy})` : undefined} />
          </g>
        </g>
      </g>
    </>
  );
}

function Mosaic({ m }: { m: MosaicMark }) {
  const picture = usePagePicture();
  if (!picture?.url) return <rect {...m.rect} fill={MISSING_PICTURE} />;
  const s = Math.max(1, m.strength);
  const region = { x: m.rect.x - s * 2, y: m.rect.y - s * 2, width: m.rect.width + s * 4, height: m.rect.height + s * 4 };
  const filter = (
    <filter id={`fx-${m.id}`} filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" {...region}>
      {m.effect === "blur" ? (
        <feGaussianBlur stdDeviation={s / 2} />
      ) : (
        <>
          {/* Each block shows one sample; softening first makes it the block's average colour. */}
          <feGaussianBlur in="SourceGraphic" stdDeviation={s / 4} result="soft" />
          <feFlood x={region.x + s / 2} y={region.y + s / 2} width={1} height={1} />
          <feComposite x={region.x} y={region.y} width={s} height={s} />
          <feTile result="grid" />
          <feComposite in="soft" in2="grid" operator="in" />
          <feMorphology operator="dilate" radius={s / 2} />
        </>
      )}
    </filter>
  );
  return <PictureIn id={m.id} picture={picture} rect={m.rect} filter={filter} />;
}

function Spotlight({ m }: { m: SpotlightMark }) {
  const picture = usePagePicture();
  const w = picture?.width ?? 10000;
  const h = picture?.height ?? 10000;
  const { x, y, width, height } = m.rect;
  const hole = m.round
    ? `M${x + width / 2},${y} a${width / 2},${height / 2} 0 1,0 0.01,0 Z`
    : `M${x},${y} h${width} v${height} h${-width} Z`;
  return <path d={`M0,0 H${w} V${h} H0 Z ${hole}`} fillRule="evenodd" fill="#000" opacity={SPOTLIGHT_DIM} />;
}

function Magnifier({ m }: { m: MagnifierMark }) {
  const picture = usePagePicture();
  const { x, y, width, height } = m.rect;
  const [cx, cy] = [x + width / 2, y + height / 2];
  const zoom = Math.max(1, m.zoom);
  const lens = picture?.url ? (
    <PictureIn id={m.id} picture={picture} rect={m.rect} round transform={`translate(${cx} ${cy}) scale(${zoom}) translate(${-cx} ${-cy})`} />
  ) : (
    <ellipse cx={cx} cy={cy} rx={width / 2} ry={height / 2} fill="#fff" />
  );
  return (
    <g>
      {lens}
      <ellipse cx={cx} cy={cy} rx={width / 2} ry={height / 2} fill="none" stroke={rgbToHex(m.color)} strokeWidth={m.width} />
    </g>
  );
}

/** The SVG of a new kind of mark, or undefined when MarkView draws it. */
export function extraShape(m: Mark): ReactNode | undefined {
  switch (m.kind) {
    case "bigarrow":
      return <polygon points={pointsAttr(bigArrowOutline(m.from, m.to, m.width, m.bend))} fill={rgbToHex(m.color)} />;
    case "elbow":
      return <Elbow m={m} />;
    case "badge":
      return <Badge m={m} />;
    case "callout":
      return <CalloutFrame m={m} />;
    case "ink":
      return m.pen && m.pen !== "pen" ? <PenStrokes m={m} /> : undefined;
    case "paper":
      return <rect {...m.rect} fill={rgbToHex(m.color)} />;
    case "mosaic":
      return <Mosaic m={m} />;
    case "spotlight":
      return <Spotlight m={m} />;
    case "magnifier":
      return <Magnifier m={m} />;
    default:
      return undefined;
  }
}
