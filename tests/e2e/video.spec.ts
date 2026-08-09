import { expect, test } from "@playwright/test";

test.describe("Video detail", () => {
  test.describe.configure({ timeout: 120_000 });

  test("renders a real video page (video or graceful not-found, never a 500)", async ({ page, request }) => {
    const res = await request.get("/api/feed?limit=5");
    const feed = res.ok() ? ((await res.json()) as { videos?: Array<{ id: string }> }) : null;
    const targetId = feed?.videos?.[0]?.id ?? "00000000-0000-0000-0000-000000000000";

    await page.goto(`/video/${targetId}`, { waitUntil: "domcontentloaded", timeout: 90_000 });

    const outcome = page.locator("video").first().or(page.getByText("Video not found", { exact: true }));
    await expect(outcome).toBeVisible({ timeout: 30_000 });
  });
});
