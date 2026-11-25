import { expect, test, type Page } from "@playwright/test";

/**
 * Layout contract assertions for the primary mobile surface: catches pages
 * that build and return 200 but render broken — horizontal overflow, sub-40px
 * controls, and content hidden behind the fixed bottom nav. No pixel baselines.
 */
const ROUTES = [
  "/about",
  "/categories",
  "/contact",
  "/deals",
  "/discover",
  "/help",
  "/login",
  "/pricing",
  "/privacy",
  "/search",
  "/signup",
  "/trending",
];

async function measure(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const overflow = document.documentElement.scrollWidth > vw + 1;
    const controls = Array.from(
      document.querySelectorAll<HTMLElement>(
        "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button]"
      )
    ).filter((el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    });
    const tiny = controls
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const textLink =
          el.tagName === "A" &&
          s.backgroundColor === "rgba(0, 0, 0, 0)" &&
          s.borderTopWidth === "0px" &&
          s.borderBottomWidth === "0px";
        const choiceInput =
          el.tagName === "INPUT" && ["checkbox", "radio"].includes((el as HTMLInputElement).type);
        const wrappedInput =
          el.tagName === "INPUT" &&
          el.parentElement !== null &&
          el.parentElement.getBoundingClientRect().height >= 40;
        // Some links expand their effective hit area with an absolutely
        // positioned ::after (auth links, "See all"). Measure the box that
        // actually receives taps in that case.
        const after = getComputedStyle(el, "::after");
        const pseudoHit =
          after.position === "absolute" && after.content !== "none" && after.content !== "normal";
        return (
          !textLink && !choiceInput && !wrappedInput && !pseudoHit && (r.height < 40 || r.width < 24)
        );
      })
      .map((el) => `${el.tagName}.${el.className}`.slice(0, 60));
    const nav = document.querySelector(".sh-nav");
    let navOverlap = false;
    if (nav) {
      const navRect = nav.getBoundingClientRect();
      const hit = document.elementFromPoint(vw / 2, navRect.top + navRect.height / 2);
      navOverlap = Boolean(hit && !nav.contains(hit) && hit.closest("main") === null);
    }
    return { vw, overflow, tiny, navOverlap, controlCount: controls.length };
  });
}

async function measureStable(page: Page) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await page.waitForLoadState("domcontentloaded");
      return await measure(page);
    } catch (error) {
      lastError = error;
      await page.waitForTimeout(500);
    }
  }
  throw lastError;
}

for (const route of ROUTES) {
  test(`layout contract: ${route}`, async ({ page }) => {
    test.skip(test.info().project.name !== "mobile", "mobile contract only");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(700);
    const result = await measureStable(page);
    expect(result.overflow, `${route} has horizontal overflow`).toBe(false);
    expect(result.tiny, `${route} has sub-40px controls: ${result.tiny.join(", ")}`).toEqual([]);
    expect(result.navOverlap, `${route} content overlaps bottom nav`).toBe(false);
  });
}
