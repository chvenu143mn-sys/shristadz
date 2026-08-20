import { expect, test } from "@playwright/test";

/**
 * Permanent e2e guard for auth layout regression.
 * Fails if /login heading/subhead drift left while logo + form stay centered.
 * Companion to unit guard: src/components/auth/AuthShell.test.tsx
 */

test.describe("Auth layout invariant", () => {
  test("login heading and subhead stay center-aligned with logo + form", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(800);

    const header = page.getByTestId("auth-header");
    const title = page.getByTestId("auth-title");
    const subhead = page.getByTestId("auth-subhead");
    const inner = page.getByTestId("auth-shell-inner");
    const outer = page.getByTestId("auth-shell-outer");

    await expect(header).toBeVisible({ timeout: 10_000 });
    await expect(title).toBeVisible();
    await expect(subhead).toBeVisible();

    // CSS class guard (same as unit test, but against shipped HTML)
    await expect(header).toHaveClass(/text-center/);
    await expect(title).toHaveClass(/text-center/);
    await expect(subhead).toHaveClass(/text-center/);
    await expect(inner).toHaveClass(/max-w-md/);
    await expect(outer).toHaveClass(/items-center/);

    // Geometric guard: title and subhead centers within ~12px of viewport center
    // (catches cases where class exists but container is not actually centered)
    const viewport = page.viewportSize();
    if (viewport) {
      const titleBox = await title.boundingBox();
      const subheadBox = await subhead.boundingBox();
      const innerBox = await inner.boundingBox();
      const viewportCenter = viewport.width / 2;

      if (titleBox) {
        const titleCenter = titleBox.x + titleBox.width / 2;
        expect(Math.abs(titleCenter - viewportCenter)).toBeLessThan(16);
      }
      if (subheadBox) {
        const subheadCenter = subheadBox.x + subheadBox.width / 2;
        expect(Math.abs(subheadCenter - viewportCenter)).toBeLessThan(16);
      }
      // Inner wrapper itself must be centered (same max-w-md as form)
      if (innerBox) {
        const innerCenter = innerBox.x + innerBox.width / 2;
        expect(Math.abs(innerCenter - viewportCenter)).toBeLessThan(16);
      }
    }
  });

  test("signup and forgot-password use same centered shell", async ({ page }) => {
    for (const url of ["/signup", "/forgot-password"]) {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      await page.waitForTimeout(500);
      const title = page.getByTestId("auth-title");
      // Page may redirect (e.g. /signup handles mode param); if shell not visible, skip
      if (!(await title.isVisible().catch(() => false))) continue;
      await expect(title).toHaveClass(/text-center/);
      await expect(page.getByTestId("auth-header")).toHaveClass(/text-center/);
      await expect(page.getByTestId("auth-shell-inner")).toHaveClass(/max-w-md/);
    }
  });
});
