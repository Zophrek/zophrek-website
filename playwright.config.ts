import { defineConfig, devices } from "@playwright/test";

/**
 * E2E runs against the PRODUCTION build (next build && next start) with mock services, so Stripe/KYC
 * auto-complete. Requires a running Supabase (local via Docker in CI, or hosted) with migrations +
 * seed applied — see docs/setup.md. Unit/integration suites do NOT need this (they use PGlite).
 */
const PORT = Number(process.env.PORT ?? 3000);
const baseURL = process.env.NEXT_PUBLIC_SITE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["html", { open: "never" }], ["list"]] : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run build && npm run start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
