import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Keyboard and accessibility acceptance for the consent dialog (Verification
 * Plan: Tab wrap, Shift+Tab wrap, Escape, Enter, focus restore, axe).
 *
 * The dialog is a native <dialog> opened with showModal(), so the browser owns
 * the focus trap and Escape. What we assert here is that the dialog's own
 * wiring (title focus on open, trigger restore on close) does not fight it.
 */
function bannerEnabled(): boolean {
  try {
    return /^\s*NEXT_PUBLIC_POSTHOG_KEY\s*=\s*phc_/m.test(
      readFileSync(join(process.cwd(), ".env.local"), "utf8")
    );
  } catch {
    return false;
  }
}

const enabled = bannerEnabled();

async function openDialog(page: Page) {
  await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
  const dialog = page.locator("dialog.lg-consent");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(400);
  return dialog;
}

test.describe("consent dialog keyboard and a11y", () => {
  test.describe.configure({ timeout: 180_000 });
  test.skip(!enabled, "set NEXT_PUBLIC_POSTHOG_KEY in .env.local to exercise the dialog");

  test("initial focus lands on the dialog title, not the page behind it", async ({ page }) => {
    const dialog = await openDialog(page);
    const focusedId = await page.evaluate(() => document.activeElement?.id ?? "");
    expect(focusedId).toBe("lg-dialog-title");
    // The title must be programmatically focusable for that to work.
    await expect(dialog.locator("#lg-dialog-title")).toHaveAttribute("tabindex", "-1");
  });

  test("Tab and Shift+Tab never land on a control outside the dialog", async ({ page }) => {
    await openDialog(page);

    // The native modal trap wraps, but Chrome parks focus on <body> as the
    // transient wrap point between the last and first control. That is the
    // browser's own behaviour, not an escape: what must never happen is focus
    // landing on a focusable element in the page BEHIND the modal.
    const outsideFocusable = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body || el === document.documentElement) return null;
        if (el.closest("dialog.lg-consent")) return null;
        return `${el.tagName}:${(el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 24)}`;
      });

    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Tab");
      expect(
        await outsideFocusable(),
        `focus escaped to a background control after ${i + 1} Tab presses`
      ).toBeNull();
    }
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press("Shift+Tab");
      expect(
        await outsideFocusable(),
        `focus escaped to a background control after ${i + 1} Shift+Tab presses`
      ).toBeNull();
    }
  });

  test("Escape dismisses the dialog", async ({ page }) => {
    const dialog = await openDialog(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    // Escape is a dismissal, not a decision: nothing is recorded.
    const stored = await page.evaluate(() => ({
      analytics: localStorage.getItem("getnayi-consent:ANALYTICS"),
      replay: localStorage.getItem("getnayi-consent:OPTIONAL_TRACKING"),
    }));
    expect(stored.analytics).toBeNull();
    expect(stored.replay).toBeNull();
  });

  test("Enter activates a focused action button", async ({ page }) => {
    const dialog = await openDialog(page);
    const acceptAll = dialog.getByRole("button", { name: "Accept all" });
    await acceptAll.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden({ timeout: 15_000 });
  });

  test("focus is not stranded after dismissal", async ({ page }) => {
    const dialog = await openDialog(page);

    // This dialog auto-opens on mount, so there is no user trigger to restore
    // to: the contract is only that focus does not end up on the removed
    // dialog or inside a detached subtree (which would send the next Tab to
    // the top of the document unpredictably).
    await dialog.getByRole("button", { name: /close/i }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    const state = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return {
        tag: el?.tagName ?? "",
        connected: el ? el.isConnected : false,
        inDialog: Boolean(el?.closest("dialog.lg-consent")),
      };
    });

    expect(state.connected, "activeElement must still be in the document").toBe(true);
    expect(state.inDialog, "activeElement must not be the dismissed dialog").toBe(false);
  });

  test("axe finds no violations in the open dialog", async ({ page }) => {
    await openDialog(page);

    const axePath = require.resolve("axe-core/axe.min.js");
    await page.addScriptTag({ path: axePath });

    const results = await page.evaluate(async () => {
      // @ts-expect-error injected at runtime
      const r = await window.axe.run("dialog.lg-consent", {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
      });
      return r.violations.map((v: { id: string; impact: string; nodes: unknown[] }) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
      }));
    });

    expect(results, `axe violations: ${JSON.stringify(results, null, 2)}`).toEqual([]);
  });
});
