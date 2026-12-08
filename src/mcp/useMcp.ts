// Runs the AI assistant connection inside the app: remembers whether the
// user turned it on, starts it on the Rust side, and answers tool calls on
// the open workspace. Saving always asks the user first.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Messages } from "../i18n/messages";
import { mcpAvailable, onMcpCall, replyMcp, setMcpEnabled, type McpCall } from "../platform/mcp";
import type { useFileActions } from "../state/useFileActions";
import type { Workspace } from "../state/useWorkspace";
import { contextFor } from "./app-context";
import { runTool } from "./tools";

const SETTING_KEY = "pdfiner.mcp";
const CONTENT_KEY = "pdfiner.mcp.content";
const MAX_LOG = 5;

type FileActions = ReturnType<typeof useFileActions>;
export type McpLogEntry = { readonly tool: string; readonly ok: boolean; readonly at: Date };

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function useMcp(ws: Workspace, io: FileActions, t: Messages) {
  const [enabled, setEnabled] = useState(() => mcpAvailable && localStorage.getItem(SETTING_KEY) === "on");
  const [command, setCommand] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [contentAllowed, setContentAllowed] = useState(() => localStorage.getItem(CONTENT_KEY) === "on");
  const [log, setLog] = useState<readonly McpLogEntry[]>([]);
  // Calls arrive between renders; they must see the latest workspace.
  const latest = useRef({ ws, io, t, contentAllowed });
  latest.current = { ws, io, t, contentAllowed };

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

  const allowContent = (on: boolean) => {
    localStorage.setItem(CONTENT_KEY, on ? "on" : "off");
    setContentAllowed(on);
  };

  return { available: mcpAvailable, enabled, toggle, contentAllowed, allowContent, command, error, log };
}

export type McpState = ReturnType<typeof useMcp>;
