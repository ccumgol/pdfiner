// A drawn form field on screen: its frame, tinted so it is seen while
// working (the tint is not saved), with its name or answer.
import { fieldCorner, isToggle, type FieldMark } from "../../model/field-marks";
import { isSideways } from "../../model/marks";

const FRAME = "#737373";
const TINT = "#2f6fed";
const NAME_PT = 7;

export function FieldShape({ m }: { m: FieldMark }) {
  const { x, y, width, height } = m.rect;
  const corner = fieldCorner(m);
  const shownHeight = isSideways(m.turn) ? width : height;
  const common = { fill: TINT, fillOpacity: 0.12, stroke: FRAME, strokeWidth: 0.75 };
  return (
    <g>
      {m.field === "radio" ? (
        <circle cx={x + width / 2} cy={y + height / 2} r={Math.min(width, height) / 2} {...common} />
      ) : (
        <rect {...m.rect} {...common} />
      )}
      {!isToggle(m.field) && (
        <text
          transform={`translate(${corner.x} ${corner.y})${m.turn ? ` rotate(${-m.turn})` : ""}`}
          x={3}
          y={Math.min(shownHeight / 2 + NAME_PT * 0.35, NAME_PT * 1.6)}
          fontSize={NAME_PT}
          fill={TINT}
        >
          {m.name}{m.required ? " *" : ""}{m.field === "choice" ? " ▾" : ""}
        </text>
      )}
    </g>
  );
}
