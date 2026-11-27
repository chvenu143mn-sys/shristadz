import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Goal 1 acceptance for the consent dialog: at each required viewport there is
 * no content overflow and every action button is reachable WITHOUT scrolling
 * past it. The dialog renders only when NEXT_PUBLIC_POSTHOG_KEY is present, so
 * this suite self-skips when the key is absent (same gate as consent.spec.ts).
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

type Reading = {
  docOverflow: number;
  dialog: { top: number; bottom: number; left: number; right: number } | null;
  dialogFits: boolean;
  gapBottom: number;
  buttons: Array<{ label: string; top: number; bottom: number; left: number; right: number; w: number; h: number }>;
  unreachable: string[];
  bodyScrolls: boolean;
  bodyHeight: number;
};

async function measure(page: Page): Promise<Reading> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const docOverflow = document.documentElement.scrollWidth - vw;

    const dialogEl = document.querySelector<HTMLElement>("dialog.lg-consent");
    const rect = dialogEl?.getBoundingClientRect() ?? null;
    const dialog = rect
      ? { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
      : null;
    const dialogFits = rect
      ? rect.top >= -1 && rect.left >= -1 && rect.bottom <= vh + 1 && rect.right <= vw + 1
      : false;
    const gapBottom = rect ? vh - rect.bottom : -1;

    const buttons = Array.from(
      document.querySelectorAll<HTMLElement>(
        "dialog.lg-consent .lg-dialogActions button, dialog.lg-consent .lg-dialogClose"
      )
    ).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30),
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        w: r.width,
        h: r.height,
      };
    });

    // "Reachable without scrolling past" = painted, non-zero, and inside the
    // viewport on both axes. Actions sit outside .lg-dialogBody, so they must
    // never be the thing that scrolls.
    const unreachable = buttons
      .filter(
        (b) =>
          b.w <= 0 ||
          b.h <= 0 ||
          b.top < -1 ||
          b.bottom > vh + 1 ||
          b.left < -1 ||
          b.right > vw + 1
      )
      .map((b) => b.label || "(unnamed)");

    const bodyEl = document.querySelector<HTMLElement>("dialog.lg-consent .lg-dialogBody");
    const bodyScrolls = bodyEl ? getComputedStyle(bodyEl).overflowY === "auto" : false;
    // Reachable buttons are not enough: on a legal consent surface the user
    // must be able to READ what they are consenting to. A body shorter than a
    // couple of text lines means the fixed chrome ate the whole dialog, which
    // is how 320x360 once shipped with a 14px scroll strip.
    const bodyHeight = bodyEl ? bodyEl.getBoundingClientRect().height : 0;

    return { docOverflow, dialog, dialogFits, gapBottom, buttons, unreachable, bodyScrolls, bodyHeight };
  });
}

async function openDialog(page: Page) {
  await page.goto("/feed", { waitUntil: "domcontentloaded", timeout: 90_000 });
  const dialog = page.locator("dialog.lg-consent");
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  // Settle the entrance so measured boxes are the resting boxes.
  await page.waitForTimeout(400);
  return dialog;
}

test.describe("consent dialog viewport acceptance", () => {
  test.describe.configure({ timeout: 180_000 });
  test.skip(!enabled, "set NEXT_PUBLIC_POSTHOG_KEY in .env.local to exercise the dialog");

  const VIEWPORTS = [
    { name: "320x568", width: 320, height: 568 },
    { name: "360x640", width: 360, height: 640 },
    { name: "375x667", width: 375, height: 667 },
    { name: "768x600", width: 768, height: 600 },
    { name: "1024x600", width: 1024, height: 600 },
  ];

  for (const vp of VIEWPORTS) {
    test(`no overflow and all actions reachable at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await openDialog(page);
      const r = await measure(page);

      expect(r.dialog, "dialog element must be present").not.toBeNull();
      expect(r.docOverflow, "document must not overflow horizontally").toBeLessThanOrEqual(1);
      expect(r.dialogFits, "dialog box must fit inside the viewport").toBe(true);
      // The card is bottom-anchored by design. A modal <dialog> carries
      // `inset-block-start: 0` from the UA stylesheet; if `top` is left unset
      // the box is over-constrained and the browser drops `bottom`, pinning the
      // card to the TOP of the screen. That shipped once and only a placement
      // assertion catches it — fit-in-viewport does not.
      expect(
        r.gapBottom,
        "dialog must be anchored to the bottom of the viewport, not the top"
      ).toBeGreaterThan(0);
      expect(r.dialog!.top, "dialog must not be pinned to the top edge").toBeGreaterThan(0);
      expect(r.unreachable, "every action must be reachable without scrolling").toEqual([]);
      expect(r.buttons.length, "dialog must expose its actions").toBeGreaterThan(0);
      expect(r.bodyScrolls, "dialog body is the scroll container, not the actions").toBe(true);
      expect(
        r.bodyHeight,
        "dialog body must leave room to read the consent text, not just the buttons"
      ).toBeGreaterThan(80);
    });
  }

  test("no overflow and all actions reachable in landscape 640x360", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 360 });
    await openDialog(page);
    const r = await measure(page);

    expect(r.docOverflow).toBeLessThanOrEqual(1);
    expect(r.dialogFits).toBe(true);
    expect(r.gapBottom, "landscape card must be bottom-anchored").toBeGreaterThan(0);
    expect(r.unreachable).toEqual([]);
    expect(r.bodyHeight, "landscape must still leave readable body height").toBeGreaterThan(80);
  });

  test("no overflow and all actions reachable at 200% zoom", async ({ page }) => {
    // Browser zoom shrinks the CSS viewport instead of scaling layout: 200% on
    // a 640x720 window lays out exactly like a 320x360 viewport. Emulating it
    // with CSS `zoom` on the root skews getBoundingClientRect for fixed
    // elements (the dialog is position:fixed), so measure the real equivalent.
    await page.setViewportSize({ width: 320, height: 360 });
    await openDialog(page);
    const r = await measure(page);

    expect(r.docOverflow, "zoomed document must not overflow").toBeLessThanOrEqual(1);
    expect(r.dialogFits, "zoomed dialog must fit inside the viewport").toBe(true);
    expect(r.gapBottom, "zoomed card must be bottom-anchored").toBeGreaterThan(0);
    expect(r.unreachable, "zoomed actions must stay reachable").toEqual([]);
    expect(
      r.bodyHeight,
      "zoomed dialog must still leave room to read the consent text"
    ).toBeGreaterThan(80);
  });
});
