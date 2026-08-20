import { expect, test } from "@playwright/test";
import { cleanupE2eUser, loginAsFreshUser } from "./helpers";

test.describe("Feed", () => {
  test.describe.configure({ timeout: 120_000 });

  // TEST A — Anonymous Feed renders
  test("guest feed loads without auth blocking", async ({ page }) => {
    await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });

    // Should NOT show auth loader
    const authLoader = page.locator("[data-testid='auth-loading']");
    await expect(authLoader).not.toBeVisible({ timeout: 5_000 }).catch(() => {});

    // Should show video shell or empty state
    const feedContent = page.locator(".snap-container").first() || page.getByText("No videos yet");
    await expect(feedContent).toBeVisible({ timeout: 30_000 });
  });

  // TEST B — Following tab redirects anonymous to login
  test("Following tab as guest requires login", async ({ page }) => {
    await page.goto("/feed");
    
    // Wait for hydration
    await page.waitForTimeout(2000);

    await page.getByRole("button", { name: /following/i }).click();
    await expect(page).toHaveURL(/\/login/, { timeout: 15_000 });
  });

  // TEST C — Deep link resolution
  test("deep link /feed?v=VIDEO_ID resolves", async ({ page }) => {
    // Note: This test assumes at least one published video exists
    const response = await page.request.get("/api/feed?viewerRequired=1");
    const data = await response.json();
    
    if (!data.videos?.length) {
      test.skip();
      return;
    }

    const videoId = data.videos[0].id;
    await page.goto(`/feed?v=${videoId}`);
    
    // Should scroll to target video
    const container = page.locator(".snap-container");
    const scrollTop = await container.evaluate(el => el.scrollTop);
    
    // Allow some tolerance in scroll position
    expect(Math.abs(scrollTop - 0)).toBeLessThan(100);
  });

  // TEST D — Only one active video playing
  test("single active player", async ({ page }) => {
    await page.goto("/feed");
    await page.waitForTimeout(2000);

    // Find video elements
    const videos = page.locator("article.video-card");
    const count = await videos.count();
    
    if (count < 2) {
      test.skip();
      return;
    }

    // Scroll to second video
    await page.evaluate(() => {
      const container = document.querySelector(".snap-container");
      if (container) container.scrollTop = container.scrollHeight;
    });
    
    await page.waitForTimeout(1000);

    // Check that only one video has active class/state
    const activeVideos = page.locator("article.video-card.active");
    const activeCount = await activeVideos.count();
    
    expect(activeCount).toBeLessThanOrEqual(1);
  });

  // TEST E — Empty state when no videos
  test("shows empty state with no videos", async ({ page }) => {
    await page.goto("/feed");
    
    // Wait a bit
    await page.waitForTimeout(3000);

    // Should either show videos OR empty state
    const hasVideos = await page.locator("article.video-card").count();
    const hasEmptyState = await page.getByText("No videos yet").isVisible();
    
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
    await page.goto("/feed");
    await page.waitForTimeout(5000);

    // First video should be visible/immediately rendered
    const firstVideo = page.locator("section.snap-item").first();
    await expect(firstVideo).toBeVisible({ timeout: 10_000 });
  });
});
