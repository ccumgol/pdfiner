// Runs the AI assistant connection inside the app: remembers whether the
// user turned it on, starts it on the Rust side, and answers tool calls on
// the open workspace. Saving always asks the user first.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Messages } from "../i18n/messages";
import { confirmDialog, type OpenedFile } from "../platform/files";
import { mcpAvailable, mcpOpenPath, mcpSaveTarget, onMcpCall, replyMcp, setMcpEnabled, type McpCall } from "../platform/mcp";
import type { useFileActions } from "../state/useFileActions";
import type { Workspace } from "../state/useWorkspace";
import { runTool, type McpContext } from "./tools";

const SETTING_KEY = "pdfiner.mcp";
const MAX_LOG = 5;

type FileActions = ReturnType<typeof useFileActions>;
export type McpLogEntry = { readonly tool: string; readonly ok: boolean; readonly at: Date };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

type Latest = { ws: Workspace; io: FileActions; t: Messages };

/** Every use reads the latest render's workspace (edits re-render between steps). */
function contextFor(get: () => Latest): McpContext {
  const ws = () => get().ws;
  const engine = () => ws().engine();
  return {
    pages: () => ws().pages,
    fileName: (docId) => ws().sources.find((s) => s.docId === docId)?.file.name ?? "?",
    open: async (paths) => {
      const files: OpenedFile[] = [];
      const skipped: string[] = [];
      for (const path of paths) {
        try {
          files.push(await mcpOpenPath(path));
        } catch (err) {
          skipped.push(`${path}: ${messageOf(err)}`);
        }
      }
      const result = files.length > 0 ? await ws().addFiles(files) : { added: 0, skipped: [], xfa: [] };
      const xfa = result.xfa.map((name) => `${name}: has an XFA form, which PDFiner cannot show or fill`);
      return { added: result.added, skipped: [...skipped, ...result.skipped, ...xfa] };
    },
    rotate: (keys, delta) => ws().rotateKeys(keys, delta),
    remove: (keys) => ws().editPages("delete", (l) => l.filter((p) => !keys.has(p.key))),
    move: (keys, beforeKey) => ws().move(keys, beforeKey),
    setSkews: (angles) => ws().skewPages(angles),
    setCrops: (crops) => ws().setCropMap(crops),
    detectSkew: async (p) => (await engine().call("detectSkew", { docId: p.docId, index: p.srcIndex, rotation: p.rotation })).degrees,
    detectContent: async (p) => (await engine().call("detectContent", { docId: p.docId, index: p.srcIndex, skew: p.skew ?? 0 })).rect,
    undo: () => ws().undo(),
    save: async (path, pages) => {
      const { t, io } = get();
      if (!(await confirmDialog(t.mcpSaveAsk(path, pages.length), t.mcpTitle))) return null;
      const target = await mcpSaveTarget(path);
      await io.saveTo(pages, target);
      return target.path;
    },
  };
}

export function useMcp(ws: Workspace, io: FileActions, t: Messages) {
  const [enabled, setEnabled] = useState(() => mcpAvailable && localStorage.getItem(SETTING_KEY) === "on");
  const [command, setCommand] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [log, setLog] = useState<readonly McpLogEntry[]>([]);
  // Calls arrive between renders; they must see the latest workspace.
  const latest = useRef({ ws, io, t });
  latest.current = { ws, io, t };

  useEffect(() => {
    if (!mcpAvailable) return;
    setMcpEnabled(enabled)
      .then((info) => {
        setCommand(info.command);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err)));
  }, [enabled]);

  const answer = useCallback(async (call: McpCall) => {
    let ok = true;
    try {
      const result = await runTool(contextFor(() => latest.current), call.tool, call.args);
      await replyMcp(call.callId, { ok: true, result: result ?? null });
    } catch (err) {
      ok = false;
      await replyMcp(call.callId, { ok: false, error: messageOf(err) }).catch((e: unknown) => console.warn("MCP reply failed", e));
    }
    setLog((l) => [{ tool: call.tool, ok, at: new Date() }, ...l].slice(0, MAX_LOG));
  }, []);

  useEffect(() => {
    if (!mcpAvailable || !enabled) return;
    const unlisten = onMcpCall((call) => void answer(call));
    return () => void unlisten.then((fn) => fn());
  }, [answer, enabled]);

  const toggle = (on: boolean) => {
    localStorage.setItem(SETTING_KEY, on ? "on" : "off");
    setEnabled(on);
  };

  return { available: mcpAvailable, enabled, toggle, command, error, log };
}

export type McpState = ReturnType<typeof useMcp>;
