// The app's content security policy must let the page reach Tauri's IPC
// endpoint. Without it, WebView2 on Windows blocks the fetch and Tauri falls
// back to postMessage, which carries only JSON: every command that sends raw
// bytes (save, split, export, text recognition) then fails.
import { describe, expect, it } from "vitest";
import configText from "../../src-tauri/tauri.conf.json?raw";

const config = JSON.parse(configText) as { app: { security: { csp: string } } };

function directive(csp: string, name: string): string[] {
  const part = csp
    .split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${name} `));
  return part ? part.split(/\s+/).slice(1) : [];
}

describe("content security policy", () => {
  const connect = directive(config.app.security.csp, "connect-src");

  it("allows the IPC endpoint on macOS and Linux", () => {
    expect(connect).toContain("ipc:");
  });

  it("allows the IPC endpoint on Windows", () => {
    expect(connect).toContain("http://ipc.localhost");
  });

  it("still allows the app's own files (bundled fonts)", () => {
    expect(connect).toContain("'self'");
  });
});
