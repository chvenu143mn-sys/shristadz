import { expect, test } from "@playwright/test";
import { installSessionCookie, markOnboarded, service } from "./helpers";

let createdUserId: string | null = null;

// FK-ordered: dependents that might exist for this fixture user first, then
// User, then auth. Path-screen tests only write onboarding state, but the
// deletes are kept in the canonical order so a future addition cannot strand
// a row behind an FK.
async function cleanupFixtureUser(): Promise<void> {
  const uid = createdUserId;
  createdUserId = null;
  if (!uid) return;
  const svc = service();
  const errors: string[] = [];
  const del = async (scope: string, q: PromiseLike<{ error: { message: string } | null }>) => {
    const { error } = await q;
    if (error) errors.push(`${scope}: ${error.message}`);
  };
  await del("Deal", svc.from("Deal").delete().eq("brandId", uid));
  await del("BrandProfile", svc.from("BrandProfile").delete().eq("userId", uid));
  await del("BrandApplication", svc.from("BrandApplication").delete().eq("userId", uid));
  await del("CreatorApplication", svc.from("CreatorApplication").delete().eq("userId", uid));
  await del("CreatorProfile", svc.from("CreatorProfile").delete().eq("userId", uid));
  await del("VideoUpload", svc.from("VideoUpload").delete().eq("userId", uid));
  await del("Video", svc.from("Video").delete().eq("creatorId", uid));
  await del("Notification", svc.from("Notification").delete().eq("userId", uid));
  await del("AuditLog", svc.from("AuditLog").delete().eq("userId", uid));
  await del("User", svc.from("User").delete().eq("id", uid));
  const { error: authErr } = await svc.auth.admin.deleteUser(uid);
  if (authErr && authErr.status !== 404) errors.push(`auth.deleteUser (${uid}): ${authErr.message}`);
  if (errors.length) throw new Error(`[cleanup] ${errors.length} error(s):\n- ${errors.join("\n- ")}`);
}

async function createFreshUnOnboardedUser(): Promise<{ email: string; password: string; uid: string }> {
  const email = `e2e-path-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@getnayi.test`;
  const password = `E2e-Pass-${Math.random().toString(36).slice(2, 14)}1`;
  const { data, error } = await service().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
  createdUserId = data.user.id;
  const { data: row, error: rowErr } = await service()
    .from("User")
    .select("id, role, \"onboardingIntent\", \"onboardingCompletedAt\"")
    .eq("id", data.user.id)
    .maybeSingle();
  if (rowErr) throw new Error(`User read failed: ${rowErr.message}`);
  if (!row) throw new Error("createUser produced no User row (handle_new_user trigger missing)");
  expect(row.onboardingCompletedAt).toBeNull();
  return { email, password, uid: data.user.id };
}

/** Dismiss the AppBoot overlay when it raced up on a cold dev server. */
async function dismissBootOverlay(page: import("@playwright/test").Page): Promise<void> {
  const overlay = page.locator('[aria-labelledby="gn-boot-title"]');
  if (await overlay.isVisible().catch(() => false)) {
    await overlay.getByRole("button", { name: /try again/i }).click().catch(() => {});
    await expect(overlay).toBeHidden({ timeout: 15_000 }).catch(() => {});
  }
}

/**
 * Walk the REAL 4-screen onboarding UI (2026-10-23 redesign) to the intent
 * screen: welcome (Get started) → interests (pick any 3) → username (unique
 * handle, wait availability) → intent. The old 6-screen carousel walk is gone
 * — the finder here mirrors the walk proven in onboarding-hashtags-oauth.spec.ts.
 */
async function walkToPathScreen(page: import("@playwright/test").Page): Promise<void> {
  await expect(page.locator('[data-testid="ob-welcome"]')).toBeVisible({ timeout: 30_000 });
  // A click landing before React hydration binds is a silent no-op — the button
  // is already in the SSR DOM. Retry until the interests screen mounts instead
  // of betting on hydration timing (observed twice: full-suite runs at position
  // 74+, fresh server, while the sibling walker test passed minutes earlier).
  const cta = page.getByRole("button", { name: "Get started" });
  for (let attempt = 0; attempt < 5; attempt++) {
    await cta.click().catch(() => {});
    try {
      await expect(page.locator('[data-testid="ob-interests"]')).toBeVisible({ timeout: 4_000 });
      break;
    } catch {
      if (attempt === 4) throw new Error("Get started never advanced past welcome (hydration race)");
    }
  }
  for (let i = 0; i < 3; i++) {
    await page.locator(".au-onbTile").nth(i).click();
  }
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.locator('[data-testid="ob-username"]')).toBeVisible({ timeout: 20_000 });
  const input = page.locator('input[aria-label="Username"]');
  await input.fill(`e2eu${Date.now().toString().slice(-9)}`);
  // The availability probe can miss its window under a busy dev server; refilling
  // retriggers the debounced fetch instead of racing one response for 10s.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await expect(page.locator('text="Available!"')).toBeVisible({ timeout: 6_000 });
      break;
    } catch {
      if (attempt === 3) throw new Error("Username never reported Available!");
      await input.fill(`e2eu${Date.now().toString().slice(-9)}`);
    }
  }
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page.locator('[data-testid="ob-intent"]')).toBeVisible({ timeout: 20_000 });
}

test.describe("Onboarding path screen", () => {
  test.describe.configure({ timeout: 120_000 });

  test.afterEach(async () => {
    await cleanupFixtureUser();
  });

  test("Shop & Discover / Continue as User completes to /feed with role USER and NO intent", async ({ page }) => {
    const { email, password, uid } = await createFreshUnOnboardedUser();
    await installSessionCookie(page.context(), email, password);
    await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
    await dismissBootOverlay(page);
    await walkToPathScreen(page);

    // "user" is the default selected mode (data-testid ob-mode-0); the footer
    // CTA completes straight into the feed without writing an intent.
    await expect(page.locator('[data-testid="ob-mode-0"]')).toHaveAttribute("aria-pressed", "true");
    await page.click('button:has-text("Launch Discovery Feed")');
    await page.waitForURL(/\/feed/, { timeout: 30_000 });

    const { data, error } = await service()
      .from("User")
      .select('role, "onboardingIntent"')
      .eq("id", uid)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.role).toBe("USER");
    expect(data?.onboardingIntent).toBeNull();
  });

  test("Create / Become a Creator diverts to /settings/billing?intent=creator with intent CREATOR", async ({ page }) => {
    const { email, password, uid } = await createFreshUnOnboardedUser();
    await installSessionCookie(page.context(), email, password);
    await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
    await dismissBootOverlay(page);
    await walkToPathScreen(page);

    await page.locator('[data-testid="ob-mode-1"]').click();
    await page.click('button:has-text("Start as Creator")');
    await page.waitForURL(/\/settings\/billing\?intent=creator/, { timeout: 30_000 });

    const { data, error } = await service()
      .from("User")
      .select('role, "onboardingIntent"')
      .eq("id", uid)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.role).toBe("USER"); // path choice never elevates role
    expect(data?.onboardingIntent).toBe("CREATOR");
  });

  test("For Brands / Become a Brand diverts to /brand/application with intent BRAND", async ({ page }) => {
    const { email, password, uid } = await createFreshUnOnboardedUser();
    await installSessionCookie(page.context(), email, password);
    await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
    await dismissBootOverlay(page);
    await walkToPathScreen(page);

    await page.locator('[data-testid="ob-mode-2"]').click();
    await page.click('button:has-text("Book Brand Deal Slots")');
    await page.waitForURL(/\/brand\/application/, { timeout: 30_000 });

    const { data, error } = await service()
      .from("User")
      .select('role, "onboardingIntent"')
      .eq("id", uid)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.role).toBe("USER");
    expect(data?.onboardingIntent).toBe("BRAND");
  });

  test("onboarding-completed user is NEVER diverted by /onboarding — lands /feed", async ({ page }) => {
    // Spec §17 test 12: once onboarding is done, /onboarding must fall through
    // to the home feed, not restart the flow or bounce to a path screen.
    const { email, password, uid } = await createFreshUnOnboardedUser();
    await markOnboarded(uid);
    await installSessionCookie(page.context(), email, password);

    await page.goto("/onboarding", { waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/feed/, { timeout: 30_000 });

    const { data, error } = await service()
      .from("User")
      .select('role, "onboardingIntent", "onboardingCompletedAt"')
      .eq("id", uid)
      .maybeSingle();
    expect(error).toBeNull();
    expect(data?.onboardingCompletedAt).not.toBeNull();
    expect(data?.role).toBe("USER");
  });
});
