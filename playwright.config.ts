import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build (`npm run build` first)
 * in DEMO_MODE with a fresh embedded database — every customer and admin
 * flow is exercised for real, without spending AI credits.
 */
const PORT = 3100;
// E2E_BASE_URL=https://staging.example runs the suite against an already
// deployed server instead (it must be in DEMO_MODE with an empty database).
const REMOTE = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: REMOTE ?? `http://localhost:${PORT}`,
    ignoreHTTPSErrors: Boolean(REMOTE),
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Use the real GPU: on software-only WebGL the site keeps the CSS hero
    // instead of the 3D mascot, so the mascot tests need hardware WebGL.
    launchOptions: { args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] },
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      testIgnore: /mobile\.spec\.ts/,
    },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: REMOTE ? undefined : {
    command: `node -e "require('fs').rmSync('.data/e2e',{recursive:true,force:true})" && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DEMO_MODE: "true",
      DEMO_DELAY_MS: "2500", // long enough to observe in-progress UI states
      PRINT_ALERTS_TICK_MS: "1000",
      FOLLOW_UP_REMINDERS: "off", // the 15-minute Telegram reminder job would add messages mid-test
      ADMIN_PASSWORD: "e2e-admin-pass",
      PGLITE_DIR: ".data/e2e",
      DISABLE_RATE_LIMITS: "true",
      INSECURE_COOKIES: "true",
      SITE_URL: `http://localhost:${PORT}`,
      // Phone alerts go to a local fake Telegram (app/api/test-telegram).
      E2E_FAKE_TELEGRAM: "true",
      // Carts count as abandoned immediately, so follow-up can be tested.
      CART_ABANDON_MINUTES: "0",
      TELEGRAM_API_BASE: `http://localhost:${PORT}/api/test-telegram`,
      // Run the same suite against a real PostgreSQL server (must be empty).
      ...(process.env.E2E_DATABASE_URL ? { DATABASE_URL: process.env.E2E_DATABASE_URL } : {}),
    },
  },
});
