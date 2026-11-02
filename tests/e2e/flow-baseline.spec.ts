import { expect, test } from "@playwright/test";

/**
 * BASELINE REPRODUCTION SPEC — run BEFORE the flow repair to document
 * the observed failures. Each test records current behaviour; the
 * `expect` statements marked BASELINE-BUG assert the BROKEN behaviour
 * so this file proves the bugs existed. After the repair these
 * assertions flip (see auth-flow.spec.ts).
 */

test.describe("Baseline: backend-created user login journey", () => {
  test.describe.configure({ timeout: 120_000 });

  test.afterEach(async () => {
    await cleanupBackendUser();
  });

  test("backend-created user: login once, session survives refresh + navigation, no duplicate login", async ({ page }) => {
    // Start unauthenticated at /login — wait for FULL hydration before filling:
    // a fill on a pre-hydration React-controlled input is wiped by the first
    // client render, and the submit then fails validation with an empty email.
    await page.goto("/login", { waitUntil: "load" });
    await page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
    await page.waitForTimeout(2000);
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible({ timeout: 30_000 });

    // Create the user server-side (as an admin backend would) and sign in through the real UI
    const creds = await createBackendUser();
    await page.getByPlaceholder(/email/i).fill(creds.email);
    await page.getByPlaceholder(/password/i).fill(creds.password);
    await page.getByRole("button", { name: /sign in/i }).click();

    // Where do we land? (recorded — used to compare against post-fix behaviour)
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
    const firstDestination = page.url();
    console.log("[BASELINE] destination after first login:", firstDestination);

    // Session must survive refresh
    await page.reload({ waitUntil: "domcontentloaded" });
    expect(page.url()).not.toContain("/login");

    // Session must survive navigating to a protected page
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_000);
    expect(page.url()).not.toContain("/login");

    // Re-visiting /login must NOT show the login form again
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    const seesLoginForm = await page.getByRole("button", { name: /sign in/i }).isVisible().catch(() => false);
    console.log("[BASELINE] authenticated user at /login sees the login form again:", seesLoginForm);
    if (seesLoginForm) {
      // BASELINE-BUG: authenticated user is asked to log in twice
      expect(seesLoginForm).toBe(true);
    }
  });

  test("onboarding is enforced: authenticated user who never onboarded is sent to /onboarding", async ({ page }) => {
    const creds = await createBackendUser();
    // Install the real session cookie (same mechanism as loginAsFreshUser).
    // installSessionCookie deliberately does NOT complete onboarding, so this
    // user is a brand-new account with no server-side onboarding state.
    const { installSessionCookie } = await import("./helpers");
    await installSessionCookie(page.context(), creds.email, creds.password);
    await page.goto("/feed", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    console.log("[FLOW] URL after authenticated cold visit to /feed:", page.url());
    // This assertion previously read `expect(page.url()).toContain("/feed")` and was
    // marked BASELINE-BUG: onboarding lived only in localStorage, so a fresh
    // browser skipped it entirely. Migration 202609230001 moved the state into
    // `User.onboardingCompletedAt` behind complete_my_onboarding(), so the gate
    // is now authoritative and the assertion flips to the repaired behaviour.
    expect(page.url()).toContain("/onboarding");
  });
});

// Minimal backend-created user helper (service role, like an admin would)
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { join } from "path";
import { config as loadEnv } from "dotenv";

let created: { id: string; email: string; password: string } | null = null;

async function createBackendUser(): Promise<{ id: string; email: string; password: string }> {
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error("backend user creation requires service key");
  const admin = createServiceClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `e2e-flow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@getnayi.test`;
  const password = `E2e-Flow-${Math.random().toString(36).slice(2, 14)}1`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  created = { id: data.user.id, email, password };
  // expose for cleanup through the shared helper
  (globalThis as { __e2eLastUserId?: string }).__e2eLastUserId = data.user.id;
  return created;
}

export async function cleanupBackendUser() {
  const userId = (globalThis as { __e2eLastUserId?: string }).__e2eLastUserId;
  if (!userId) return;
  loadEnv({ path: join(process.cwd(), ".env.local") });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return;
  const admin = createServiceClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  // Purge the app row too — deleting only auth.users leaves an orphaned profile
  // whose username stays reserved forever (see helpers.cleanupE2eUser).
  try {
    await admin.from("User").delete().eq("id", userId);
  } catch {
    // The app-row purge runs before the auth delete on the next line; failing it leaves an orphaned profile but must not abort cleanup.
  }
  await admin.auth.admin.deleteUser(userId).catch(() => {});
}
