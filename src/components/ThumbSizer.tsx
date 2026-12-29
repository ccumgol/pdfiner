// Two buttons that make the thumbnails smaller or larger; smaller ones
// stand in several columns.
import { ZoomIn, ZoomOut } from "lucide-react";
import { useMessages } from "../i18n/context";
import { canStepThumb } from "../model/thumb-size";
import type { ViewState } from "../state/useView";
import { IconButton } from "./ui/IconButton";

export function ThumbSizer({ views }: { views: Pick<ViewState, "thumbPx" | "stepThumbs"> }) {
  const t = useMessages();
  return (
    <span className="thumb-sizer">
      <IconButton icon={ZoomOut} label={t.thumbsSmaller} hint={t.thumbsHint} onClick={() => views.stepThumbs(-1)} disabled={!canStepThumb(views.thumbPx, -1)} />
      <IconButton icon={ZoomIn} label={t.thumbsLarger} onClick={() => views.stepThumbs(1)} disabled={!canStepThumb(views.thumbPx, 1)} />
    </span>
  );
}
