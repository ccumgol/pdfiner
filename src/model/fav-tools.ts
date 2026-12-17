// The annotate tools a person gathered in a section of their own at the
// start of the tool bar, in the order they were added. Kept on this computer.
import type { MarkTool } from "../i18n/marks-messages";
import { loadList, storeList } from "./stored-list";

export const FAV_TOOLS_KEY = "pdfiner.favTools";

/** The saved tools that (still) exist, each once. */
export const loadFavTools = (storage: Pick<Storage, "getItem">, known: readonly MarkTool[]): MarkTool[] => [
  ...new Set(loadList(storage, FAV_TOOLS_KEY, (v): v is MarkTool => known.some((k) => k === v))),
];

export const storeFavTools = (storage: Pick<Storage, "setItem">, tools: readonly MarkTool[]): boolean =>
  storeList(storage, FAV_TOOLS_KEY, tools);

/** The list without `tool`, or with it at the end. */
export const toggleFav = (tools: readonly MarkTool[], tool: MarkTool): MarkTool[] =>
  tools.includes(tool) ? tools.filter((x) => x !== tool) : [...tools, tool];
