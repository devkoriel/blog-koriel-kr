import { defineConfig } from "@playwright/test";

const LOCAL_URL = "http://localhost:8788";
// Set PLAYWRIGHT_BASE_URL to test a deployed site (a PR preview or production)
// instead of the local build.
const externalUrl = process.env.PLAYWRIGHT_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: externalUrl ?? LOCAL_URL,
    channel: "chrome",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "e2e", testIgnore: "**/screens.spec.ts" },
    { name: "screens", testMatch: "**/screens.spec.ts" },
  ],
  webServer: externalUrl
    ? undefined
    : {
        // wrangler applies _headers, _redirects and html_handling the way
        // production does. It serves dist/, so run `pnpm build` first.
        command: "pnpm preview",
        url: LOCAL_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
        // SIGTERM lets wrangler remove its .wrangler/tmp bundle on the way out.
        gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
        env: { WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" },
      },
});
