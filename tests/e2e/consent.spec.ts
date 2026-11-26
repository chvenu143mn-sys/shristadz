import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginAsFreshUser } from "./helpers";

/**
 * Consent management + preferences dialog.
 *
 * The preferences dialog only renders when NEXT_PUBLIC_POSTHOG_KEY is present
 * (the gate: no key = nothing to gate for tracking decisions), so the dialog
 * block below skips itself when the key is absent — the default e2e run stays
 * dialog-free. To exercise it, put the key in .env.local (the file `next dev`
 * actually inlines into the client bundle — a process-env-only key never
 * reaches an already-running server):
 *
 *   NEXT_PUBLIC_POSTHOG_KEY=phc_…  in  .env.local
 *   npx playwright test tests/e2e/consent.spec.ts
 *
 * Remove it again to return to the default suite.
 */

function hasBannerKey(): boolean {
  if (Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY)) return true;
  try {
    return /^\s*NEXT_PUBLIC_POSTHOG_KEY\s*=\s*phc_/m.test(readFileSync(join(process.cwd(), ".env.local"), "utf8"));
  } catch {
    return false;
  }
}

const bannerEnabled = hasBannerKey();

/**
 * AppBoot budgets a cold/slow boot at ~9s (6s + 3s retry) before raising its
 * full-screen overlay, and that overlay can land mid-test when an upstream
 * blip pushes /api/flow/state past the budget — then it intercepts every
 * click. Dismiss and retry, same handling as feed.spec.
 */
async function clickThroughBoot(page: Page, target: Locator) {
  const overlay = page.locator('[aria-labelledby="gn-boot-title"]');
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await overlay.isVisible().catch(() => false)) {
      await overlay.getByRole("button", { name: /try again/i }).click().catch(() => {});
      await expect(overlay).toBeHidden({ timeout: 20_000 }).catch(() => {});
    }
    try {
      await target.click({ timeout: 5_000 });
      return;
    } catch (err) {
      if (attempt === 2) throw err;
    }
  }
}

test.describe("Consent management (signed in)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("settings consent page renders for a signed-in user", async ({ context, page }) => {
    await loginAsFreshUser(context);
    await page.goto("/settings/legal/consent");
    await expect(page.getByRole("heading", { name: "Privacy & consent" })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("heading", { name: "Tracking choices" })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("switch", { name: "Analytics" })).toBeVisible();
    await expect(page.getByRole("switch", { name: "Session replay" })).toBeVisible();
  });

  test("grant → withdraw → re-grant round trip via the API", async ({ context }) => {
    await loginAsFreshUser(context);

    const grant1 = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant1.status()).toBe(200);

    const list1 = await context.request.get("/api/legal/consent");
    expect(list1.status()).toBe(200);
    const rows1 = (await list1.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows1.find((r) => r.purpose === "ANALYTICS")?.status).toBe("GRANTED");

    // No action field = withdraw (back-compat default the banner used).
    const withdraw = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS" },
    });
    expect(withdraw.status()).toBe(200);
    const list2 = await context.request.get("/api/legal/consent");
    const rows2 = (await list2.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows2.find((r) => r.purpose === "ANALYTICS")?.status).toBe("WITHDRAWN");

    // Re-grant after withdrawal — the two-way guard from migration 202610010003.
    const grant2 = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant2.status()).toBe(200);
    const list3 = await context.request.get("/api/legal/consent");
    const rows3 = (await list3.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows3.find((r) => r.purpose === "ANALYTICS")?.status).toBe("GRANTED");
  });

  test("switch toggles withdraw → grant round trip", async ({ context, page }) => {
    await loginAsFreshUser(context);
    const grant = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "grant" },
    });
    expect(grant.status()).toBe(200);

    await page.goto("/settings/legal/consent");
    const analyticsSwitch = page.getByRole("switch", { name: "Analytics" });
    await expect(analyticsSwitch).toHaveAttribute("aria-checked", "true", { timeout: 30_000 });
    await clickThroughBoot(page, analyticsSwitch);
    await expect(page.getByText("Consent withdrawn", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(analyticsSwitch).toHaveAttribute("aria-checked", "false", { timeout: 15_000 });
    await clickThroughBoot(page, analyticsSwitch);
    await expect(page.getByText("Consent granted", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(analyticsSwitch).toHaveAttribute("aria-checked", "true", { timeout: 15_000 });
  });

  test("deny persists an explicit DENIED record", async ({ context }) => {
    await loginAsFreshUser(context);
    const deny = await context.request.post("/api/legal/consent", {
      data: { purpose: "ANALYTICS", action: "deny" },
    });
    expect(deny.status()).toBe(200);
    const list = await context.request.get("/api/legal/consent");
    const rows = (await list.json()).data as Array<{ purpose: string; status: string }>;
    expect(rows.find((r) => r.purpose === "ANALYTICS")?.status).toBe("DENIED");
  });
});

test("Cookie Policy switches mirror the live consent store", async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("getnayi-consent:ANALYTICS")) {
      localStorage.setItem("getnayi-consent:ANALYTICS", "granted");
    }
    if (!localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING")) {
      localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", "declined");
    }
  });
  await page.goto("/legal/cookies", { waitUntil: "domcontentloaded", timeout: 90_000 });
  await expect(page.getByRole("switch", { name: "Analytics cookies" })).toHaveAttribute("aria-checked", "true", {
    timeout: 20_000,
  });
  await expect(page.getByRole("switch", { name: "Session replay cookies" })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("switch", { name: "Session replay cookies" }).click();
  const replay = JSON.parse((await page.evaluate(() => localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"))) ?? "{}");
  expect(replay.state).toBe("granted");
});

test.describe("Consent persistence hardening (guest)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("legacy bare-string values migrate to structured records without changing meaning", async ({ page }) => {
    await page.addInitScript(() => {
      // Seed only on the very first load; after migration the records exist and
      // must not be overwritten back to legacy strings on subsequent navigations.
      if (!localStorage.getItem("getnayi-consent:ANALYTICS")) {
        localStorage.setItem("getnayi-consent:ANALYTICS", "granted");
      }
      if (!localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING")) {
        localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", "declined");
      }
    });
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(2000);
    const rec = await page.evaluate(() => ({
      analytics: localStorage.getItem("getnayi-consent:ANALYTICS"),
      replay: localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"),
    }));
    const a = JSON.parse(rec.analytics ?? "{}");
    const r = JSON.parse(rec.replay ?? "{}");
    expect(a.state).toBe("granted");
    expect(r.state).toBe("declined");
    // Reload must not re-ask: both purposes are decided.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });

  test("storage-unavailable shows an in-dialog notice and never grants silently", async ({ page }) => {
    await page.addInitScript(() => {
      // Only writes are blocked; reads must keep working so the app can report
      // the undecided state truthfully.
      Storage.prototype.setItem = function () {
        throw new DOMException("quota", "QuotaExceededError");
      };
    });
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Accept all" }).click();
    await expect(page.locator(".lg-consent [role='status']")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/applies only for this session/)).toBeVisible();
    // Dialog remains open (choice not silently recorded as saved).
    await expect(banner).toBeVisible();
  });

  test("cross-tab consent changes sync to other open tabs", async ({ context }) => {
    const pageA = await context.newPage();
    const pageB = await context.newPage();
    await pageA.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await pageB.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await pageA.waitForTimeout(1500);
    await pageB.waitForTimeout(1500);
    await pageA.evaluate(() => {
      localStorage.setItem("getnayi-consent:ANALYTICS", "granted");
    });
    await expect.poll(
      async () =>
        JSON.parse((await pageB.evaluate(() => localStorage.getItem("getnayi-consent:ANALYTICS"))) ?? "{}").state,
      { timeout: 10_000 }
    ).toBe("granted");
  });

  test("reopening Cookie Settings reflects previously saved choices", async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem("getnayi-consent:ANALYTICS")) {
        localStorage.setItem("getnayi-consent:ANALYTICS", "granted");
      }
      if (!localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING")) {
        localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", "declined");
      }
    });
    await page.goto("/legal/cookies", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await expect(page.getByRole("switch", { name: "Analytics cookies" })).toHaveAttribute("aria-checked", "true", {
      timeout: 20_000,
    });
    await expect(page.getByRole("switch", { name: "Session replay cookies" })).toHaveAttribute("aria-checked", "false");
    // Toggle and navigate away, then return — the change must persist.
    await page.getByRole("switch", { name: "Session replay cookies" }).click();
    await page.goto("/discover", { waitUntil: "domcontentloaded" });
    await page.goto("/legal/cookies", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("switch", { name: "Session replay cookies" })).toHaveAttribute("aria-checked", "true", {
      timeout: 20_000,
    });
  });

  test("analytics requests are blocked before consent and only attempted after grant", async ({ context }) => {
    const page = await context.newPage();
    const analyticsAttempts: string[] = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (/posthog\.com|clarity\.ms|bing\.com/.test(url)) {
        analyticsAttempts.push(url);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(2000);
    expect(analyticsAttempts).toHaveLength(0);

    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Accept all" }).click();
    await page.waitForTimeout(1500);
    expect(analyticsAttempts.length).toBeGreaterThan(0);
  });

  test("analytics stays disabled after rejection", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("getnayi-consent:ANALYTICS", "declined");
      localStorage.setItem("getnayi-consent:OPTIONAL_TRACKING", "declined");
    });
    const attempts: string[] = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (/posthog\.com|clarity\.ms|bing\.com/.test(url)) {
        attempts.push(url);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(2500);
    expect(attempts).toHaveLength(0);
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });
});

test.describe("Consent banner (requires NEXT_PUBLIC_POSTHOG_KEY)", () => {
  test.describe.configure({ timeout: 120_000 });
  test.skip(!bannerEnabled, "set NEXT_PUBLIC_POSTHOG_KEY in the process env to exercise the banner");

  test("banner appears on /feed for a fresh guest with both choices", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await expect(banner.getByRole("button", { name: "Accept all" })).toBeVisible();
    await expect(banner.getByRole("button", { name: "Only necessary" })).toBeVisible();
    await expect(banner.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/legal/privacy-policy"
    );
  });

  test("banner never appears on credential screens", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForTimeout(1_500); // past the 700ms arm delay
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });

  test("Accept all persists a grant, hides the banner, and stays hidden", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Accept all" }).click();
    await expect(banner).not.toBeVisible({ timeout: 5_000 });
    const granted = await page.evaluate(() => ({
      analytics: localStorage.getItem("getnayi-consent:ANALYTICS"),
      replay: localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"),
    }));
    const a = JSON.parse(granted.analytics ?? "{}");
    const r = JSON.parse(granted.replay ?? "{}");
    expect(a.state).toBe("granted");
    expect(r.state).toBe("granted");
    expect(typeof a.timestamp).toBe("string");
    expect(typeof r.timestamp).toBe("string");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1_500);
    await expect(page.locator(".lg-consent")).not.toBeVisible();
  });

  test("Only necessary persists a decline and hides the banner", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Only necessary" }).click();
    await expect(banner).not.toBeVisible({ timeout: 5_000 });
    const declined = await page.evaluate(() => ({
      analytics: localStorage.getItem("getnayi-consent:ANALYTICS"),
      replay: localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"),
    }));
    expect(JSON.parse(declined.analytics ?? "{}").state).toBe("declined");
    expect(JSON.parse(declined.replay ?? "{}").state).toBe("declined");
  });

  test.describe("banner never covers sheet CTAs (320x568 first session)", () => {
    test.use({ viewport: { width: 320, height: 568 } });
    test.skip(!bannerEnabled, "set NEXT_PUBLIC_POSTHOG_KEY in the process env to exercise the banner");

    test("auth sheet Sign in stays reachable while the banner is up", async ({ page }) => {
      // Seed one video through the client refetch (guests with an empty SSR
      // feed call loadInitialFeed, which hits /api/feed from the browser and
      // can be stubbed — no DB seed needed).
      const stubVideo = {
        id: "e2e-consent-sheet-video",
        title: "Consent overlap probe",
        description: "Seeded client-side so the guest like affordance renders.",
        videoUrl: "",
        thumbnailUrl:
          "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==",
        captionTrackUrl: null,
        duration: null,
        likeCount: 0,
        commentCount: 0,
        saveCount: 0,
        viewCount: 1,
        isLiked: false,
        isSaved: false,
        createdAt: new Date().toISOString(),
        disclosure: null,
        creator: {
          id: "e2e-consent-creator",
          username: "e2e-consent-creator",
          name: "Consent Probe",
          image: null,
          isVerified: false,
          followerCount: 0,
          isFollowing: false,
          displayName: null,
        },
        products: [],
        category: null,
      };
      await page.route("**/api/feed*", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ videos: [stubVideo], nextCursor: null, viewerId: null }),
        })
      );

      await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
      const banner = page.locator(".lg-consent");
      await expect(banner).toBeVisible({ timeout: 20_000 });

      const overlay = page.locator('[aria-labelledby="gn-boot-title"]');
      if (await overlay.isVisible().catch(() => false)) {
        await overlay.getByRole("button", { name: /try again/i }).click().catch(() => {});
        await expect(overlay).toBeHidden({ timeout: 20_000 }).catch(() => {});
      }

      // Guest gated action opens the auth sheet. On this 320x568 viewport the
      // one-time consent card spans nearly the whole screen and covers the
      // action rail, so a pointer click can never land — activate the same
      // onClick handler by keyboard instead (focus + Enter; Enter is not a
      // feed shortcut, so the global key handler ignores it). The like also
      // swallows the tap while authState is still LOADING, so retry until
      // the sheet lands.
      const like = page.getByRole("button", { name: /^Like,/ }).first();
      await expect(like).toBeVisible({ timeout: 30_000 });
      const sheet = page.locator('.fn-sheet[aria-label="Sign in"]');
      for (let attempt = 0; attempt < 3; attempt++) {
        await like.press("Enter", { timeout: 15_000 });
        if (await sheet.isVisible().catch(() => false)) break;
        await expect(sheet).toBeVisible({ timeout: 4_000 }).catch(() => {});
        if (await sheet.isVisible().catch(() => false)) break;
      }
      await expect(sheet).toBeVisible({ timeout: 15_000 });
      const signIn = sheet.getByRole("link", { name: "Sign in" });
      await expect(signIn).toBeVisible();
      // Let the 260ms sheet entrance animation settle: mid-flight the CTA
      // sits lower than its resting box, which would skew the overlap read.
      await page.waitForTimeout(500);

      // The banner must yield to the open sheet: hidden, or at least
      // geometrically disjoint from the sheet CTA on this small viewport.
      const relation = await page.evaluate(() => {
        const bannerEl = document.querySelector(".lg-consent");
        const ctaEl = document.querySelector('.fn-sheet[aria-label="Sign in"] .fn-sheet-cta');
        if (!bannerEl || bannerEl.getClientRects().length === 0) return "banner-hidden";
        if (!ctaEl) return "cta-missing";
        const b = bannerEl.getBoundingClientRect();
        const c = ctaEl.getBoundingClientRect();
        const overlap = !(b.bottom <= c.top || b.top >= c.bottom || b.right <= c.left || b.left >= c.right);
        return overlap ? "overlap" : "disjoint";
      });
      expect(["banner-hidden", "disjoint"]).toContain(relation);

      // Closing the sheet in place (no navigation) returns the banner — the
      // yield is scoped to open sheets only, not a one-way dismissal.
      const maybeLater = sheet.getByRole("button", { name: "Maybe later" });
      await expect(maybeLater).toBeVisible();
      await maybeLater.click();
      await expect(sheet).toBeHidden({ timeout: 15_000 });
      await expect(banner).toBeVisible({ timeout: 15_000 });

      // Reopen for the click-through: guest like → auth sheet again (keyboard
      // again — the consent card is back and covers the rail).
      await like.press("Enter", { timeout: 15_000 });
      await expect(sheet).toBeVisible({ timeout: 15_000 });
      await page.waitForTimeout(500);

      // The CTA actually receives the click (not intercepted by the banner).
      await signIn.click();
      await expect(page).toHaveURL(/\/login/, { timeout: 30_000 });
    });
  });
});

test.describe("Consent privacy hardening (session replay independence + masking)", () => {
  test.describe.configure({ timeout: 120_000 });

  const RECORDING_RE = /\/rec\//;

  test("sensitive auth fields carry PostHog + Clarity masking attributes", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const maskAttrs = await page.evaluate(() => {
      const pick = (name: string) => {
        const el = document.querySelector<HTMLInputElement>(`input[name="${name}"]`);
        return el
          ? { ph: el.hasAttribute("data-ph-no-capture"), clarity: el.hasAttribute("data-clarity-mask") }
          : null;
      };
      return { email: pick("email"), password: pick("password") };
    });
    expect(maskAttrs.password).toEqual({ ph: true, clarity: true });
    expect(maskAttrs.email).toEqual({ ph: true, clarity: true });

    await page.goto("/reset-password", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const reset = await page.evaluate(() => {
      const el = document.querySelector<HTMLInputElement>('input[name="new-password"]');
      return el ? { ph: el.hasAttribute("data-ph-no-capture"), clarity: el.hasAttribute("data-clarity-mask") } : null;
    });
    expect(reset).toEqual({ ph: true, clarity: true });
  });

  test("guest storage failure shows the session-only notice", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () {
        throw new DOMException("quota", "QuotaExceededError");
      };
    });
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
    const banner = page.locator(".lg-consent");
    await expect(banner).toBeVisible({ timeout: 20_000 });
    await banner.getByRole("button", { name: "Accept all" }).click();
    await expect(page.locator(".lg-consent [role='status']")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(/applies only for this session/)).toBeVisible();
    await expect(banner).toBeVisible();
  });
});
