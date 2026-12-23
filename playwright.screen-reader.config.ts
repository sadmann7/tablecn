import { screenReaderConfig } from "@guidepup/playwright";
import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const port = Number(process.env.PORT) || 3000;
const baseURL = `http://localhost:${port}`;

// Starts the real screen reader (NVDA on Windows, VoiceOver on macOS), so it
// only runs on a machine set up with `pnpm test:screen-reader:setup`.
export default defineConfig({
  ...screenReaderConfig,
  testDir: "e2e",
  testMatch: "**/screen-reader.spec.ts",
  // CI splits this one spec file across jobs, each still with one worker.
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  timeout: 5 * 60_000,
  reportSlowTests: null,
  reporter: isCI ? [["list"], ["github"]] : "list",
  use: {
    ...screenReaderConfig.use,
    baseURL,
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next dev --port ${port}`,
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    stdout: isCI ? "pipe" : "ignore",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: isCI ? "chrome" : undefined,
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
