// The AI assistant connection (MCP) on the Rust side (src-tauri/src/mcp).
// Only the desktop app has it; in a plain browser it is not offered.
import { invoke } from "@tauri-apps/api/core";
import { isDesktopApp } from "./os";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { OpenedFile, SaveTarget } from "./files";

export const mcpAvailable = isDesktopApp;

export type McpInfo = { enabled: boolean; command: string };
export type McpCall = { callId: number; tool: string; args: unknown };

const CALL_EVENT = "mcp-call";

export const setMcpEnabled = (enabled: boolean) => invoke<McpInfo>("mcp_set_enabled", { enabled });

export const replyMcp = (callId: number, outcome: { ok: true; result: unknown } | { ok: false; error: string }) =>
  invoke<void>("mcp_reply", outcome.ok ? { callId, ok: true, result: outcome.result } : { callId, ok: false, error: outcome.error });

export const onMcpCall = (handler: (call: McpCall) => void) => getCurrentWindow().listen<McpCall>(CALL_EVENT, (e) => handler(e.payload));

/** Registers a PDF the assistant named; Rust refuses paths outside the home folder. */
export const mcpOpenPath = (path: string) => invoke<OpenedFile>("mcp_open_path", { path });

/** Registers a new file to write; call only after the user approved it. */
export const mcpSaveTarget = (path: string) => invoke<SaveTarget>("mcp_save_target", { path });
