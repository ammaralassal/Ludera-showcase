import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests (CAP-59). They drive the real app: the Next.js build, the
 * FastAPI API, Postgres and MinIO. Start those first (see README.md,
 * "End-to-end tests"); this config does not start any server itself.
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./test-results",
  // Four tests, each with its own users and games. One worker keeps the
  // run order and the logs easy to follow.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["json", { outputFile: "test-results/results.json" }],
  ],
  use: {
    baseURL,
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
