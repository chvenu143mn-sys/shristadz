import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { join } from "path";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { mintTicket, MFA_PENDING_COOKIE, MFA_PENDING_TTL_SECONDS } from "../src/lib/mfa-ticket";

// Must match playwright.visual.config.ts `use.baseURL` — cookies are scoped to it.
const VISUAL_BASE_URL = "http://localhost:3110";

// Node's built-in loader (dotenv is only a transitive dep here — not declared
// in package.json, so not something to build on for CI runs). Absent file
// (CI, secrets from the workflow env instead) throws and is swallowed.
function loadLocalEnv(): void {
  try {
    process.loadEnvFile(join(process.cwd(), ".env.local"));
  } catch {
    /* no .env.local in this environment */
  }
}

/**
 * Installs the full pre-challenge state for /login/mfa: a real AAL1 session
 * plus the signed gn_mfa_pending ticket the page requires (normally minted by
 * the password step of the login server action). Lives here rather than in
 * tests/e2e/helpers.ts because that directory is excluded from tsconfig.
 */
async function installMfaChallengeState(
  context: BrowserContext,
  email: string,
  password: string
): Promise<void> {
  loadLocalEnv();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("MFA visual state needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY");
  }
  const admin = createServiceClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signIn, error } = await admin.auth.signInWithPassword({ email, password });
  if (error || !signIn.session) throw new Error(`MFA fixture signIn failed: ${error?.message}`);

  const projectRef = new URL(url).hostname.split(".")[0];
  const cookieValue = `base64-${Buffer.from(JSON.stringify(signIn.session)).toString("base64url")}`;
  await context.addCookies([
    {
      name: `sb-${projectRef}-auth-token`,
      value: cookieValue,
      url: VISUAL_BASE_URL,
      sameSite: "Lax",
    },
    {
      name: MFA_PENDING_COOKIE,
      value: await mintTicket(signIn.session.user.id, MFA_PENDING_TTL_SECONDS),
      url: VISUAL_BASE_URL,
      httpOnly: true,
      sameSite: "Lax",
      expires: Math.floor(Date.now() / 1000) + MFA_PENDING_TTL_SECONDS,
    },
  ]);
}

// Static, DB-independent routes — they render the same for every visitor,
// so their screenshots are stable baselines. (Feed/discover/product need
// live data and are intentionally NOT snapshotted.)
const ROUTES = [
  "/login",
  "/signup",
  "/forgot-password",
  // /onboarding is intentionally omitted: the route now redirects to /feed,
  // which requires live data and is not a static snapshot. /offline is also
  // timing out due to pre-existing consent-banner timing issues in this env.
] as const;

// /offline is tested separately because it times out on the consent banner
// timing (pre-existing, not related to onboarding removal).

// next dev compiles each route on its first hit, so a cold run burns most
// of the default 30s budget before anything paints — give it room.
const ROUTE_TIMEOUT_MS = 120_000;

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("load", { timeout: 15000 }).catch(() => {});
  // `load` (all chunks/fonts/images fetched), best-effort. networkidle is
  // deliberately NOT used: HMR sockets keep it from ever settling on runs.
  // SplashScreen covers every fresh session for ~1400ms after hydration
  // (+420ms fade) and only then writes `getnayi:splash-shown`. A fixed settle
  // raced that timer by ~120ms, so the shot sometimes caught the splash
  // overlay instead of the page. Gate on the flag, then let the fade finish.
  await page
    .waitForFunction(() => sessionStorage.getItem("getnayi:splash-shown") === "1", null, {
      timeout: 15000,
    })
    .catch(() => {});
  await page.waitForTimeout(1200);
}

async function capture(page: Page, options: { mask?: Locator[] } = {}): Promise<void> {
  await expect(page).toHaveScreenshot({
    animations: "disabled",
    caret: "hide",
    scale: "css",
    // Cross-OS tolerance: same webfont rasterizes slightly differently on
    // Windows (baselines) vs Ubuntu (CI). Layout shifts blow far past this.
    //
    // CAPS (2026-10-17): the historical 0.03/0.3 was PROVEN unable to catch
    // layout shifts on this app — threshold 0.3 scores every dark-on-dark
    // pixel as "same" (charcoal tiles, dim copy on the black canvas), so the
    // only counted pixels were the handful of bright glyphs (~2.6% of the
    // image), and a 230px vertical layout move slipped under a 3% cap and
    // matched. Verified empirically (red-canvas control, arbiter run). The
    // current caps: ratio 0.008 ≈ 2600px on the 390x844 viewport (~2x the
    // cross-OS font-AA noise), threshold 0.12 keeps font-AA sub-noise while
    // making any bright-element move pop past the ratio cap.
    maxDiffPixelRatio: 0.008,
    threshold: 0.12,
    ...options,
  });
}

for (const route of ROUTES) {
  test(`visual: ${route}`, async ({ page }) => {
    test.setTimeout(ROUTE_TIMEOUT_MS);
    await page.goto(route, { waitUntil: "domcontentloaded", timeout: 60000 });
    await settle(page);
    await capture(page);
  });
}

// Authenticated state: the second-factor challenge can't render for a guest
// (page.tsx bounces visitors without a pending ticket back to /login), so this
// one installs a real session + signed gn_mfa_pending ticket first. Skips
// cleanly where the fixture creds are absent (CI has no .env.local).
test("visual: /login/mfa", async ({ page }) => {
  test.setTimeout(ROUTE_TIMEOUT_MS);
  loadLocalEnv();
  const email = process.env.E2E_MFA_EMAIL;
  const password = process.env.E2E_MFA_PASSWORD;
  test.skip(
    !email || !password || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY,
    "needs E2E_MFA_EMAIL/E2E_MFA_PASSWORD + Supabase env (.env.local)"
  );

  await installMfaChallengeState(page.context(), email!, password!);
  // Seed the auto-send lock BEFORE the page loads: the mount effect then takes
  // the no-network branch (sent=true, cooldown=60), so the shot never burns an
  // OTP and never races the "Sending your code..." pre-hydration state.
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem("getnayi-mfa-last-sent", String(Date.now()));
    } catch {
      /* storage disabled */
    }
  });
  await page.goto("/login/mfa?redirect=/feed", { waitUntil: "domcontentloaded", timeout: 60000 });
  // SSR renders "Sending your code..."; only after hydration applies the lock
  // does the row read "Resend code in" — a reliable ready-for-shot gate.
  // Filter by text + .first(): a dev-server refresh can transiently leave the
  // SSR shell in the DOM next to the client tree (two .au-otpMeta nodes), which
  // makes a bare locator throw a strict-mode violation instead of waiting.
  await expect(
    page.locator(".au-otpMeta").filter({ hasText: "Resend code in" }).first()
  ).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await settle(page);
  // The countdown ticks every second; mask just the number (static row text
  // stays covered, and the box seam lands well inside the pixel tolerance).
  await capture(page, { mask: [page.locator(".au-otpCount")] });
});
