// Browser E2E tests (M0-7): the app's UI runs in Chrome against the Vite dev
// server, with the browser stand-ins for files (a file chooser to open,
// downloads to save). Desktop-only parts (native dialogs, menus) are not covered.
import { defineConfig } from "@playwright/test";

const PORT = 1420;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The Chrome already installed (also on GitHub's Linux runners): no browser download.
    channel: "chrome",
    locale: "ko-KR",
    acceptDownloads: true,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    // A version with news to show (e2e/whats-new.spec.ts).
    env: { PDFINER_VERSION: "1.1.0" },
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
