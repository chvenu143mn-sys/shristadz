import { defineConfig, devices } from "@playwright/test";
import { tmpdir } from "node:os";
import path from "node:path";

// Artifacts live OUTSIDE the app tree on purpose. Playwright rewrites them on
// every run; when they sit under the app dir Next's dev watcher treats the
// writes as source changes and recompiles while the suite is running. That
// re-emits the 6.6 MB dev `layout.js` mid-download, Chromium gets a truncated
// chunk (`SyntaxError: Invalid or unexpected token`), React never hydrates,
// SplashScreen never dismisses and every screenshot captures the splash.
// CI points VISUAL_ARTIFACTS_DIR at runner.temp so the upload step finds them.
const ARTIFACTS_DIR = process.env.VISUAL_ARTIFACTS_DIR ?? path.join(tmpdir(), "getnayi-visual");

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
  reporter: [["html", { outputFolder: path.join(ARTIFACTS_DIR, "report"), open: "never" }]],
  outputDir: path.join(ARTIFACTS_DIR, "test-results"),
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
    // Consent-banner determinism: the banner arms 700ms after mount whenever
    // NEXT_PUBLIC_POSTHOG_KEY is inlined, and /offline is the only snapshotted
    // route outside its hidden list. CI has no key (baselines have no banner)
    // while local .env.local does — so /offline flapped on a 700ms timer.
    // Forcing the key off here matches CI and the committed baselines and
    // keeps posthog.js out of every capture. Playwright merges this over
    // process.env, which Next.js prefers over .env.local.
    env: { NEXT_PUBLIC_POSTHOG_KEY: "" },
    // Never reuse a server someone left on :3110. reuseExistingServer let a
    // stale dev server (started from a different working tree) answer these
    // tests, so the suite silently screenshotted the WRONG app and reported
    // failures that had nothing to do with the code under test. If :3110 is
    // busy, fail loudly instead.
    reuseExistingServer: false,
    timeout: 240 * 1000,
  },
});
