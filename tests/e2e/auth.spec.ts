import { expect, test } from "@playwright/test";

/**
 * Permanent e2e guard for auth layout regression.
 * Fails if /login heading/subhead drift left while logo + form stay centered.
 *
 * Selector note: /login, /signup and /forgot-password do NOT render AuthShell —
 * each page ships its own au-root > au-outer > au-shell > au-header markup
 * (LoginForm / CreateAccount), so there is no data-testid in the DOM. The
 * AuthShell.test.tsx unit test covers the component; this covers the shipped HTML.
 */

test.describe("Auth layout invariant", () => {
  test("login heading and subhead stay center-aligned with logo + form", async ({ page }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded", timeout: 30_000 });
    await page.waitForTimeout(800);

    const header = page.locator(".au-header");
    const title = page.locator(".au-title");
    const subhead = page.locator(".au-sub");
    const inner = page.locator(".au-shell");
    const outer = page.locator(".au-outer");

    await expect(header).toBeVisible({ timeout: 10_000 });
    await expect(title).toBeVisible();
    await expect(subhead).toBeVisible();

    // CSS class guard (same as unit test, but against shipped HTML).
    // Centering lives in the au-* classes (auth.css), not Tailwind utilities.
    await expect(header).toHaveClass(/^au-header$/);
    await expect(title).toHaveClass(/^au-title$/);
    await expect(subhead).toHaveClass(/^au-sub$/);
    await expect(inner).toHaveClass(/^au-shell$/);
    await expect(outer).toHaveClass(/^au-outer$/);

    // Geometric guard: title and subhead centers within ~16px of viewport center
    // (catches cases where class exists but container is not actually centered)
    const viewport = page.viewportSize();
    if (viewport) {
      const titleBox = await title.boundingBox();
      const subheadBox = await subhead.boundingBox();
      const innerBox = await inner.boundingBox();
      const viewportCenter = viewport.width / 2;

      expect(titleBox, "title must render").not.toBeNull();
      expect(subheadBox, "subhead must render").not.toBeNull();
      expect(innerBox, "shell must render").not.toBeNull();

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

      // Both routes render the shell server-side — a missing heading is a
      // regression, not a soft skip (an earlier version of this test silently
      // `continue`d past a shell that never rendered).
      const title = page.locator(".au-title");
      await expect(title).toBeVisible({ timeout: 10_000 });
      await expect(title).toHaveClass(/^au-title$/);
      await expect(page.locator(".au-header")).toHaveClass(/^au-header$/);
      await expect(page.locator(".au-shell")).toHaveClass(/^au-shell$/);

      const viewport = page.viewportSize();
      const box = await title.boundingBox();
      if (viewport && box) {
        const center = box.x + box.width / 2;
        expect(Math.abs(center - viewport.width / 2)).toBeLessThan(16);
      }
    }
  });
});
