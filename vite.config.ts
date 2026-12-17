/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import process from "node:process";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const host = process.env.TAURI_DEV_HOST;

/** PDFINER_VERSION stands in for the version in E2E tests (the "what's new" window). */
const appVersion: string = process.env.PDFINER_VERSION ?? JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

/** Build number for the About window: commit count and commit id, e.g. "19.374bed4". */
function buildNumber(dev: boolean): string {
  const git = (args: string) => execSync(`git ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  try {
    const build = `${git("rev-list --count HEAD")}.${git("rev-parse --short HEAD")}`;
    return dev ? `${build}-dev` : build;
  } catch (error) {
    console.warn("No git build number:", error instanceof Error ? error.message : error);
    return dev ? "dev" : "unknown";
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __APP_BUILD__: JSON.stringify(buildNumber(command === "serve")),
  },
  // mupdf ships WASM and uses top-level await: keep it out of pre-bundling
  // and build for modern engines (WKWebView, WebView2).
  optimizeDeps: { exclude: ["mupdf"] },
  build: { target: "esnext" },
  worker: { format: "es" as const },

  // Tauri: keep Rust errors visible and use a fixed port.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },

  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
}));
