import { defineConfig, devices } from "@playwright/test";

const isCI = !!process.env.CI;
const port = Number(process.env.PORT) || 3000;
const baseURL = `http://localhost:${port}`;

const BASES_SPECS = [
  "**/a11y.spec.ts",
  "**/data-grid-checked-rows.spec.ts",
  "**/data-grid-column-header.spec.ts",
  "**/data-grid-drag-pinned.spec.ts",
  "**/data-grid-editor-pinned.spec.ts",
  "**/data-grid-undo.spec.ts",
  "**/hide-column.spec.ts",
];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  globalTimeout: isCI ? 15 * 60_000 : undefined,
  reporter: isCI ? [["list"], ["github"]] : "list",
  use: {
    baseURL,
    locale: "en-US",
    trace: "on-first-retry",
  },
  webServer: {
    command: isCI
      ? `node_modules/.bin/next start --port ${port}`
      : `node_modules/.bin/next dev --port ${port}`,
    url: baseURL,
    reuseExistingServer: !isCI,
    timeout: 120_000,
    stdout: isCI ? "pipe" : "ignore",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: [
        "**/record-data-table-launch.spec.ts",
        ...BASES_SPECS,
        "**/screen-reader.spec.ts",
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "a11y",
      testMatch: BASES_SPECS,
      timeout: 60_000,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
});
