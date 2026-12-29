// The commands for the selected pages, shared by the Page menu and the menu
// of the right mouse button on a thumbnail or page.
import type { Messages } from "../i18n/messages";
import { canStepThumb } from "../model/thumb-size";
import { check, cmd, submenu, type MenuItemSpec } from "./command";
import type { Doc } from "./useDocument";

/** Turn, copy, move, delete and take out the selected pages. */
export function pageCommands(t: Messages, doc: Doc): MenuItemSpec[] {
  const { ws, io, clipboard } = doc;
  const count = ws.selection.keys.size;
  const some = !doc.inTool && count > 0;
  const idle = some && !doc.busy;
  const others = count < ws.pages.length;
  return [
    cmd("rotate-left", t.rotateLeft, () => void ws.rotate(-90), some, "CmdOrCtrl+["),
    cmd("rotate-right", t.rotateRight, () => void ws.rotate(90), some, "CmdOrCtrl+]"),
    cmd("rotate-half", t.rotateHalf, () => void ws.rotate(180), some),
    "-",
    { ...cmd("page-cut", t.pageCut, clipboard.cut, some), keys: "CmdOrCtrl+X" },
    { ...cmd("page-copy", t.pageCopy, clipboard.copy, some), keys: "CmdOrCtrl+C" },
    { ...cmd("page-paste", t.pagePaste, clipboard.paste, !doc.inTool && !doc.busy && clipboard.full), keys: "CmdOrCtrl+V" },
    cmd("duplicate", t.duplicate, () => void ws.duplicate(), some, "CmdOrCtrl+D"),
    submenu("page-move", t.pageMove, [
      cmd("move-first", t.pageMoveFirst, () => void ws.moveTo("first"), some && others),
      cmd("move-back", t.pageMoveBack, () => void ws.moveTo("back"), some && others),
      cmd("move-forward", t.pageMoveForward, () => void ws.moveTo("forward"), some && others),
      cmd("move-last", t.pageMoveLast, () => void ws.moveTo("last"), some && others),
    ], some && others),
    cmd("delete", t.delete, () => void ws.remove(), some),
    "-",
    cmd("page-extract", t.pageExtract, io.extractSelection, idle && others),
    ...(io.selectionInNewWindow ? [cmd("page-window", t.pageNewWindow, io.selectionInNewWindow, idle)] : []),
    submenu("page-export", t.pageExport, [
      cmd("export-one", t.pageExportOne, io.exportSelection, idle),
      cmd("export-each", t.pageExportEach, io.exportEach, idle),
      cmd("export-pictures", t.exportPictures, doc.askSelectedPictures, idle),
    ], idle),
    ...(doc.printSelection ? [cmd("page-print", t.pagePrint, doc.printSelection, idle)] : []),
  ];
}

/** The menu of the right mouse button: the page commands, the tools on this page, and the thumbnails. */
export function pageContextMenu(t: Messages, doc: Doc): MenuItemSpec[] {
  const { ws, io, views } = doc;
  const { view } = views;
  const some = ws.selection.keys.size > 0;
  return [
    ...pageCommands(t, doc),
    "-",
    cmd("page-crop", t.crop, doc.crop, some, "CmdOrCtrl+K"),
    cmd("page-annotate", t.annotate, doc.annotate, some, "CmdOrCtrl+Shift+A"),
    cmd("page-insert", t.insertFiles, io.insertDialog, !doc.busy, "CmdOrCtrl+Shift+I"),
    "-",
    cmd("select-all", t.menuSelectAll, ws.selectAll, true, "CmdOrCtrl+A"),
    cmd("thumbs-larger", t.thumbsLarger, () => views.stepThumbs(1), canStepThumb(views.thumbPx, 1)),
    cmd("thumbs-smaller", t.thumbsSmaller, () => views.stepThumbs(-1), canStepThumb(views.thumbPx, -1)),
    check("props", t.viewProps, view.props, views.toggleProps, true, PROPS_KEY),
  ];
}

/** Shows or hides the properties panel. */
export const PROPS_KEY = "CmdOrCtrl+Alt+P";
