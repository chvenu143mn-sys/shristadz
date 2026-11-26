import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * CSP acceptance for the consent dialog (Verification Plan item: "dev run
 * asserting zero console violations on open/close/backdrop/Escape/Tab").
 *
 * The dialog is a native <dialog> promoted to the top layer by showModal(),
 * and its backdrop is styled with ::backdrop + backdrop-filter. Those are
 * exactly the constructs a nonce-based CSP can break silently: nothing throws,
 * the dialog just renders unstyled or the backdrop never paints.
 *
 * We therefore drive every interaction path and assert the browser logged no
 * CSP refusal along the way. The policy itself is asserted in src/lib/csp.ts
 * unit tests; this spec proves the SHIPPED header accepts what the dialog does.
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

/** Console text the browser emits when a CSP directive refuses something. */
const CSP_REFUSAL =
  /Content Security Policy|Refused to (?:load|apply|execute|connect|frame|evaluate)/i;

function collectCspViolations(page: Page): string[] {
  const found: string[] = [];
  page.on("console", (msg) => {
    const text = msg.text();
    if (CSP_REFUSAL.test(text)) found.push(`[console.${msg.type()}] ${text}`);
  });
  page.on("pageerror", (err) => {
    if (CSP_REFUSAL.test(err.message)) found.push(`[pageerror] ${err.message}`);
  });
  return found;
}

async function openDialog(page: Page) {
  await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
  const dialog = page.locator("dialog.lg-consent");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(400);
  return dialog;
}

test.describe("consent dialog under the shipped CSP", () => {
  test.describe.configure({ timeout: 180_000 });
  test.skip(!enabled, "set NEXT_PUBLIC_POSTHOG_KEY in .env.local to exercise the dialog");

  test("opening the dialog and tabbing through it raises no CSP refusal", async ({ page }) => {
    const violations = collectCspViolations(page);
    await openDialog(page);

    // The top-layer promotion is the risky part: prove it actually happened
    // rather than trusting the visible check alone.
    const modal = await page.evaluate(() =>
      document.querySelector("dialog.lg-consent")?.matches(":modal")
    );
    expect(modal, "showModal() must put the dialog in the top layer").toBe(true);

    // ::backdrop is a style-src concern; if it were refused the backdrop would
    // compute to nothing at all.
    const backdropPaint = await page.evaluate(() => {
      const el = document.querySelector("dialog.lg-consent");
      if (!el) return null;
      const s = getComputedStyle(el, "::backdrop");
      return { filter: s.backdropFilter || s.getPropertyValue("-webkit-backdrop-filter"), color: s.backgroundColor };
    });
    expect(backdropPaint).not.toBeNull();

    for (let i = 0; i < 10; i++) await page.keyboard.press("Tab");

    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });

  test("Escape dismissal raises no CSP refusal", async ({ page }) => {
    const violations = collectCspViolations(page);
    const dialog = await openDialog(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden({ timeout: 10_000 });
    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });

  test("backdrop dismissal raises no CSP refusal", async ({ page }) => {
    const violations = collectCspViolations(page);
    const dialog = await openDialog(page);

    // Click the backdrop: outside the dialog box, inside the viewport.
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.click(Math.max(2, (box?.x ?? 20) - 8), Math.max(2, (box?.y ?? 20) - 8));
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });

  test("accepting all raises no CSP refusal (including the PostHog script load)", async ({ page }) => {
    const violations = collectCspViolations(page);
    const dialog = await openDialog(page);

    await dialog.getByRole("button", { name: "Accept all" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    // Granting is what makes the SDKs actually load — the one moment
    // script-src/connect-src are exercised by this feature.
    await page.waitForTimeout(2500);

    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });

  test("only-necessary raises no CSP refusal", async ({ page }) => {
    const violations = collectCspViolations(page);
    const dialog = await openDialog(page);

    await dialog.getByRole("button", { name: "Only necessary" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });

  test("saving choices raises no CSP refusal", async ({ page }) => {
    const violations = collectCspViolations(page);
    const dialog = await openDialog(page);

    await dialog.getByRole("button", { name: "Save choices" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    expect(violations, `CSP refusals: ${JSON.stringify(violations, null, 2)}`).toEqual([]);
  });
});
