// The icon of each annotate tool (Lucide, ISC licence).
import {
  ArrowBigRight, ArrowUpRight, Circle, CornerDownRight, Eraser, Flag, Flashlight, FormInput, Grid3x3, Hash, Highlighter,
  Image, MessageSquare, MousePointer2, PaintRoller, Pencil, RectangleEllipsis, RectangleHorizontal, Signature, Slash, Square,
  SquareRoundCorner, Stamp, StickyNote, TextCursorInput, TextSelect, Type, ZoomIn, type LucideIcon,
} from "lucide-react";
import type { MarkTool } from "../../i18n/marks-messages";

export const TOOL_ICONS: Record<MarkTool, LucideIcon> = {
  form: FormInput,
  select: MousePointer2,
  edittext: TextCursorInput,
  text: Type,
  callout: MessageSquare,
  note: StickyNote,
  image: Image,
  signature: Signature,
  stamp: Stamp,
  signhere: Flag,
  whiteout: RectangleHorizontal,
  paper: PaintRoller,
  erase: Eraser,
  mosaic: Grid3x3,
  highlight: TextSelect,
  marker: Highlighter,
  ink: Pencil,
  rect: Square,
  roundrect: SquareRoundCorner,
  ellipse: Circle,
  line: Slash,
  arrow: ArrowUpRight,
  bigarrow: ArrowBigRight,
  elbow: CornerDownRight,
  badge: Hash,
  spotlight: Flashlight,
  magnifier: ZoomIn,
  field: RectangleEllipsis,
};
