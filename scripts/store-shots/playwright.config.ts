// Store screenshots (not a test run): `pnpm exec playwright test -c scripts/store-shots`.
// Needs the dev server on port 1420. Pictures land in design/store/<lang>/.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "*.shots.ts",
  timeout: 120_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:1420",
    channel: "chrome",
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    locale: "ko-KR",
  },
});
