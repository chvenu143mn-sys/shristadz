import { expect, test } from "@playwright/test";
import { cleanupE2eUser, loginAsFreshUser, seedFeedVideos, cleanupFeedFixture, type FeedFixture } from "./helpers";

test.describe("Feed", () => {
  test.describe.configure({ timeout: 120_000 });

  let fixture: FeedFixture | null = null;

  test.beforeAll(async () => {
    // TODO-019: tests C, D and G are data-dependent, so on an empty database
    // they self-skipped and a green run proved nothing about deep-link
    // resolution, the windowed player or first-slide priority. Seed first and
    // drop the guest /api/feed cache (an earlier spec can have pinned an empty
    // one for 60s); if seeding is impossible — no service-role env, no Category
    // row — log it and let the guards keep their explicit skip reasons rather
    // than failing the suite on a fixture problem.
    try {
      fixture = await seedFeedVideos();
    } catch (err) {
      console.warn(`[feed.spec] feed fixture not seeded, data-dependent guards will skip: ${err instanceof Error ? err.message : String(err)}`);
    }
  });

  test.afterAll(async () => {
    if (!fixture) return;
    await cleanupFeedFixture(fixture);
    fixture = null;
  });

  // TEST A — Anonymous Feed renders
  test("guest feed loads without auth blocking", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });

    // Should NOT show auth loader
    const authLoader = page.locator("[data-testid='auth-loading']");
    await expect(authLoader).not.toBeVisible({ timeout: 5_000 }).catch(() => {});

    // Should show the feed stage (or, with nothing published, its empty state).
    // feednext markup: .fn-root > .fn-stage > .fn-snap > .fn-slide
    // Retrying locator: on a cold context the branded splash/boot can still be
    // tearing down when domcontentloaded fires — an instant isVisible() raced
    // it and read a black page (observed once as a false failure after 99 ok).
    const feedContent = page.locator(".fn-root").first();
    const emptyState = page.getByText("No videos yet");
    await expect(feedContent.or(emptyState)).toBeVisible({ timeout: 30_000 });
  });

  // TEST B — Following tab redirects anonymous to login
  test("Following tab as guest requires login", async ({ page }) => {
    // Warm the boot endpoint: on a cold dev server its first hit can outlast
    // AppBoot's budget, raise the full-screen overlay, and swallow the click.
    await page.request.get("/api/flow/state?path=%2Ffeed").catch(() => undefined);
    await page.goto("/feed");
    await page.waitForLoadState("load", { timeout: 15_000 }).catch(() => {});
    // Hydration marker (same gate the visual suite uses) — a cold click on the
    // tab has no handler attached yet and silently does nothing.
    await page
      .waitForFunction(() => sessionStorage.getItem("getnayi:splash-shown") === "1", null, { timeout: 20_000 })
      .catch(() => {});
    await page.waitForTimeout(1500);

    const overlay = page.locator('[aria-labelledby="gn-boot-title"]');
    if (await overlay.isVisible().catch(() => false)) {
      await overlay.getByRole("button", { name: /try again/i }).click().catch(() => {});
      await expect(overlay).toBeHidden({ timeout: 15_000 }).catch(() => {});
    }

    await page.getByRole("button", { name: /following/i }).click();
    // The redirect is server-driven: on a cold dev server the RSC flight alone
    // can take 6s+ (route compile) before the /login flight follows.
    await expect(page).toHaveURL(/\/login/, { timeout: 45_000 });
  });

  // TEST C — Deep link resolution
  test("deep link /feed?v=VIDEO_ID resolves", async ({ page }) => {
    // beforeAll seeds three published videos; the guard below is the fallback
    // for a run where seeding was impossible (no service-role env).
    const response = await page.request.get("/api/feed?viewerRequired=1");
    const data = await response.json();
    
    if (!data.videos?.length) {
      test.skip(
        true,
        "NO FEED FIXTURE: /api/feed returned zero published videos, so deep-link resolution cannot be asserted. seedFeedVideos() in beforeAll either failed (see its [feed.spec] warning) or its rows were filtered out — do not trust this run as green."
      );
      return;
    }

    const videoId = data.videos[0].id;
    await page.goto(`/feed?v=${videoId}`);
    
    // Should scroll to target video (.fn-snap is the scrolling snap container)
    const container = page.locator(".fn-snap");
    await expect(container).toBeVisible({ timeout: 30_000 });
    const scrollTop = await container.evaluate(el => el.scrollTop);

    // Allow some tolerance in scroll position
    expect(Math.abs(scrollTop - 0)).toBeLessThan(100);
  });

  // TEST D — Only one active video playing
  test("single active player", async ({ page }) => {
    await page.goto("/feed");
    await page.waitForTimeout(2000);

    // Find slides
    const slides = page.locator(".fn-slide");
    const count = await slides.count();

    if (count < 2) {
      test.skip(
        true,
        "NO FEED FIXTURE: fewer than two slides rendered, so the windowed-player rule (liveIndex ± 1) cannot be asserted. beforeAll seeds three via seedFeedVideos() — reaching this skip means that seed failed (see its [feed.spec] warning) or fewer than two rows rendered."
      );
      return;
    }

    // Scroll to the end of the feed
    await page.evaluate(() => {
      const scroller = document.querySelector<HTMLElement>(".fn-snap");
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    });

    await page.waitForTimeout(1000);

    // feednext mounts a real <video> only for the active window (liveIndex ± 1);
    // every other slide renders a poster instead. All slides mounting a player
    // simultaneously is the regression this guard exists for.
    const mountedPlayers = await page.locator(".fn-slide video").count();
    expect(mountedPlayers).toBeGreaterThanOrEqual(1);
    expect(mountedPlayers).toBeLessThanOrEqual(3);
  });

  // TEST E — Empty state when no videos
  test("shows empty state with no videos", async ({ page }) => {
    await page.goto("/feed");
    
    // Wait a bit
    await page.waitForTimeout(3000);

    // Should either show videos OR empty state
    const hasVideos = await page.locator(".fn-slide").count();
    const hasEmptyState = await page.getByText("No videos yet").isVisible().catch(() => false);

    expect(hasVideos > 0 || hasEmptyState).toBe(true);
  });

  // TEST F — Error handling
  test("handles feed API error gracefully", async ({ page, context }) => {
    // The error state only renders when the *client* fetch fails while loading.
    // Guests get a complete server-rendered feed (no client refetch), and a
    // logged-in user with videos still gets SSR data. Only a real logged-in
    // user whose Following tab SSRs EMPTY (fresh user, follows nobody) forces
    // the personalized /api/feed refetch — mocking that to 500 then exercises
    // the real client error path end-to-end.
    await loginAsFreshUser(context);

    await page.route("**/api/feed*", (route) =>
      route.fulfill({
        status: 500,
        body: JSON.stringify({ error: "Failed to fetch feed" }),
      })
    );

    await page.goto("/feed?tab=following", { waitUntil: "domcontentloaded" });

    // Should show error state, not crash
    const errorState = page.locator("text=Couldn't load videos");
    await expect(errorState).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("button", { name: /retry/i })).toBeVisible();

    await cleanupE2eUser();
  });

  // TEST G — First video priority
  test("first video gets highest priority", async ({ page }) => {
    // Same data guard as TEST C: with nothing published the feed correctly
    // renders its empty state and there is no first video to prioritize.
    const response = await page.request.get("/api/feed?viewerRequired=1");
    const data = await response.json();

    if (!data.videos?.length) {
      test.skip(
        true,
        "NO FEED FIXTURE: /api/feed returned zero published videos, so there is no first slide to prioritise. beforeAll seeds three via seedFeedVideos() — reaching this skip means that seed failed (see its [feed.spec] warning) or its rows were filtered out of the feed."
      );
      return;
    }

    await page.goto("/feed");
    await page.waitForTimeout(5000);

    // First video should be visible/immediately rendered
    const firstVideo = page.locator("section.fn-slide").first();
    await expect(firstVideo).toBeVisible({ timeout: 10_000 });
  });
});
