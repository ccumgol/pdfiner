// The McpContext over the running app: every use reads the latest render's
// workspace (edits re-render between steps of one tool call).
import { readPicture } from "../components/marks/read-picture";
import type { Messages } from "../i18n/messages";
import { duplicatePages, type PageRef } from "../model/pages";
import { loadStamps } from "../model/stamps";
import { withRecognized } from "../model/text-edit";
import { confirmDialog, type OpenedFile } from "../platform/files";
import { fontsFor } from "../platform/fonts";
import { mcpOpenPath, mcpSaveTarget } from "../platform/mcp";
import { assetsFor, toRef, type useFileActions } from "../state/useFileActions";
import { recognizePage } from "../state/useOcr";
import type { Workspace } from "../state/useWorkspace";
import type { McpContext, RenderedPicture } from "./tool-kit";

type FileActions = ReturnType<typeof useFileActions>;
export type Latest = { ws: Workspace; io: FileActions; t: Messages; contentAllowed: boolean };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** A picture of one page built the way it would be saved (or unturned and uncropped). */
async function renderPage(ws: Workspace, page: PageRef, asSaved: boolean, widthPx: number): Promise<RenderedPicture> {
  const ref = asSaved ? toRef(page) : { ...toRef(page), rotation: 0 as const, crop: undefined };
  const engine = ws.engine();
  const { files } = await engine.call("compose", { groups: [[ref]], assets: { ...assetsFor(ws, [page]), ...(await fontsFor([page])) } });
  const opened = await engine.call("open", { bytes: files[0] });
  try {
    const [info] = opened.pages;
    return await engine.call("render", { docId: opened.docId, index: 0, scale: widthPx / info.width });
  } finally {
    await engine.call("close", { docId: opened.docId });
  }
}

async function openPaths(ws: Workspace, paths: readonly string[]) {
  const files: OpenedFile[] = [];
  const skipped: string[] = [];
  for (const path of paths) {
    try {
      files.push(await mcpOpenPath(path));
    } catch (err) {
      skipped.push(`${path}: ${messageOf(err)}`);
    }
  }
  const result = files.length > 0 ? await ws.addFiles(files) : { added: 0, skipped: [], xfa: [] };
  const xfa = result.xfa.map((name) => `${name}: has an XFA form, which PDFiner cannot show or fill`);
  return { added: result.added, skipped: [...skipped, ...result.skipped, ...xfa] };
}

export function contextFor(get: () => Latest): McpContext {
  const ws = () => get().ws;
  const engine = () => ws().engine();
  return {
    pages: () => ws().pages,
    fileName: (docId) => ws().sources.find((s) => s.docId === docId)?.file.name ?? "?",
    contentAllowed: () => get().contentAllowed,
    open: (paths) => openPaths(ws(), paths),
    rotate: (keys, delta) => ws().rotateKeys(keys, delta),
    remove: (keys) => ws().editPages("delete", (l) => l.filter((p) => !keys.has(p.key))),
    duplicate: (keys) => ws().editPages("duplicate", (l) => duplicatePages(l, keys)),
    move: (keys, beforeKey) => ws().move(keys, beforeKey),
    setSkews: (angles) => ws().skewPages(angles),
    setCrops: (crops) => ws().setCropMap(crops),
    detectSkew: async (p) => (await engine().call("detectSkew", { docId: p.docId, index: p.srcIndex, rotation: p.rotation })).degrees,
    detectContent: async (p) => (await engine().call("detectContent", { docId: p.docId, index: p.srcIndex, skew: p.skew ?? 0 })).rect,
    textLines: async (p) => withRecognized(await engine().call("textLines", { docId: p.docId, index: p.srcIndex }), p.ocr),
    pageText: async (p) => (await engine().call("pageText", { docId: p.docId, index: p.srcIndex })).lines,
    renderPage: (p, asSaved, widthPx) => renderPage(ws(), p, asSaved, widthPx),
    recognize: async (p) => (await recognizePage(ws(), p))?.lines ?? null,
    setOcr: (found) => ws().ocrPages(found),
    fields: () => ws().sources.flatMap((s) => s.fields.map((field) => ({ docId: s.docId, field }))),
    fillField: (docId, name, value) => ws().fillField(docId, name, value),
    markPage: (key, change) => ws().markPage(key, change),
    stamps: () => loadStamps(localStorage).map(({ id, name, aspect }) => ({ id, name, aspect })),
    stampAsset: async (id) => {
      const stamp = loadStamps(localStorage).find((s) => s.id === id);
      if (!stamp) throw new Error("the stamp is gone");
      const pic = await readPicture(stamp.dataUrl);
      return ws().addAsset(pic.bytes, pic.mime);
    },
    undo: () => ws().undo(),
    save: async (path, pages, password) => {
      const { t, io } = get();
      if (!(await confirmDialog(t.mcpSaveAsk(path, pages.length, password !== undefined), t.mcpTitle, { yes: t.yes, no: t.no }))) return null;
      const target = await mcpSaveTarget(path);
      await io.saveTo(pages, target, password);
      return target.path;
    },
  };
}
