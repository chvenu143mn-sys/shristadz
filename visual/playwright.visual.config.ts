import { defineConfig, devices } from "@playwright/test";

// Visual regression suite — the "security camera" for the app's appearance.
// typecheck/lint/verify:css catch broken code; these tests catch pages that
// build fine but LOOK wrong (shifted layout, overlapping text, bad colors).
//
// How it works: each test screenshots a route and pixel-compares it against
// the committed baseline in visual/*.spec.ts-snapshots/. A mismatch fails CI
// and uploads before/after/diff photos as artifacts for human review.
//
// Baselines live in git on purpose. To accept a NEW look after an intentional
// redesign:  npm run test:visual:update   (then review + commit the new PNGs)
// Flakiness controls: CSS/SMIL animations frozen, caret hidden, generous
// cross-OS pixel tolerance (baselines are generated on Windows, CI runs
// Ubuntu — font rasterization differs by a few hundred pixels).
export default defineConfig({
  // Paths are relative to this config file (visual/).
  testDir: ".",
  testMatch: "**/*.visual.spec.ts",
  fullyParallel: true,
  reporter: [["html", { outputFolder: "playwright-report", open: "never" }]],
  outputDir: "test-results",
  use: {
    baseURL: "http://localhost:3110",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["iPhone 13"],
        // Device profile only supplies dimensions — always run Chromium
        // (the only browser installed in CI and locally).
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        hasTouch: false,
      },
    },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: "npm run dev -- --port 3110",
    url: "http://localhost:3110/login",
    // Local Windows checkouts on OneDrive cannot host Next's .next dir
    // (EINVAL on readlink). Point VISUAL_APP_DIR at a synced copy outside
    // OneDrive; CI runs the repo itself (leave unset).
    cwd: process.env.VISUAL_APP_DIR,
    reuseExistingServer: !process.env.CI,
    timeout: 240 * 1000,
  },
});
