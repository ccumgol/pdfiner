// Turns the AI assistant connection on or off and shows how to set up
// MCP apps (Claude, Cursor, Gemini CLI, Antigravity, Codex), plus the last few requests.
import { useState } from "react";
import { useMessages } from "../i18n/context";
import type { McpState } from "../mcp/useMcp";
import { useModal } from "./useModal";

type Props = { open: boolean; mcp: McpState; onClose: () => void };

/** JSON strings escape backslashes, so Windows paths stay valid. */
const desktopConfig = (command: string) =>
  JSON.stringify({ mcpServers: { pdfiner: { command, args: ["--mcp"] } } }, null, 2);
const codeCommand = (command: string) => `claude mcp add pdfiner -- "${command}" --mcp`;
/** TOML literal strings keep backslashes as they are. */
const codexConfig = (command: string) => `[mcp_servers.pdfiner]\ncommand = '${command}'\nargs = ["--mcp"]`;

function CopyBlock({ text }: { text: string }) {
  const t = useMessages();
  const [copied, setCopied] = useState(false);
  const copy = () =>
    navigator.clipboard
      .writeText(text)
      .then(() => setCopied(true))
      .catch((err: unknown) => console.warn("copy failed", err));
  return (
    <div className="mcp-copy">
      <pre>{text}</pre>
      <button type="button" onClick={() => void copy()}>{copied ? t.mcpCopied : t.mcpCopy}</button>
    </div>
  );
}

export function McpDialog({ open, mcp, onClose }: Props) {
  const t = useMessages();
  const ref = useModal(open);
  return (
    <dialog ref={ref} className="split-dialog mcp-dialog" onCancel={onClose} onClose={onClose}>
      <h2>{t.mcpTitle}</h2>
      <p>{t.mcpIntro}</p>
      {!mcp.available ? (
        <p className="muted">{t.mcpUnavailable}</p>
      ) : (
        <>
          <label className="protect-choice">
            <input type="checkbox" checked={mcp.enabled} onChange={(e) => mcp.toggle(e.target.checked)} />
            <strong>{t.mcpToggle}</strong>
          </label>
          {mcp.error && <p className="status status-error" role="alert">{t.mcpError(mcp.error)}</p>}
          <label className="protect-choice">
            <input type="checkbox" checked={mcp.contentAllowed} onChange={(e) => mcp.allowContent(e.target.checked)} />
            <strong>{t.mcpContentToggle}</strong>
          </label>
          <p className="muted">{mcp.contentAllowed ? t.mcpContentNote : t.mcpPrivacy}</p>
          <p className="muted">{t.mcpSafety}</p>
          {mcp.enabled && mcp.command && (
            <>
              <h3>{t.mcpSetupJson}</h3>
              <CopyBlock text={desktopConfig(mcp.command)} />
              <h3>{t.mcpSetupCode}</h3>
              <CopyBlock text={codeCommand(mcp.command)} />
              <h3>{t.mcpSetupCodex}</h3>
              <CopyBlock text={codexConfig(mcp.command)} />
              <h3>{t.mcpRecent}</h3>
              {mcp.log.length === 0 ? (
                <p className="muted">{t.mcpNoCalls}</p>
              ) : (
                <ul className="mcp-log">
                  {mcp.log.map((e, i) => (
                    <li key={i}>
                      {e.at.toLocaleTimeString()} · <code>{e.tool}</code>
                      {!e.ok && <span className="status-error"> · {t.mcpFailed}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
      <div className="dialog-actions">
        <span className="spacer" />
        <button type="button" className="primary" onClick={onClose}>{t.mcpClose}</button>
      </div>
    </dialog>
  );
}
