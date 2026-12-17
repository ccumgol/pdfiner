// Which annotations pages are drawn with. The page view and its
// thumbnails follow the user's choice; everywhere else they always show.
import { createContext } from "react";
import { ALL_SHOWN, type Shown } from "../model/annots-shown";

export const AnnotsShownContext = createContext<Shown>(ALL_SHOWN);
