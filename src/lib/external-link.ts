"use client";

/**
 * External-store link opener.
 *
 * Problem: inside an installed PWA (iOS standalone / Android TWA), links open
 * in an in-app browser window and stay trapped there. Same-origin URLs make it
 * worse  -  a `/api/r/affiliate?...` hop is same-origin, so it never escapes.
 *
 * Strategy, in order:
 *  1. iOS standalone PWA (`navigator.standalone`): Safari escapes via the
 *     `x-safari-https://` scheme, which hands the URL to the real Safari app.
 *  2. Android (any): an `intent://` URL with a browser fallback opens the
 *     system browser / native app chooser instead of the in-app WebView.
 *  3. Everything else (desktop, mobile browser tab): a normal new-tab open.
 *
 * Tracking is fire-and-forget BEFORE opening so the redirect hop (`/api/r/…`)
 * is never in the user's navigation path  -  the store opens directly.
 */

type OpenOptions = {
  /** Fire-and-forget beacon; must not block or navigate. */
  onOpen?: () => void;
  /** Optional same-origin attribution hop, fetched without following the redirect. */
  trackPath?: string;
};

function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  return window.matchMedia?.("(display-mode: standalone)")?.matches ?? false;
}

function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && (navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints! > 1)
  );
}

function isAndroid(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android/i.test(navigator.userAgent);
}

/**
 * Opens an absolute product URL in the system browser / native app.
 * Returns true when it navigated away itself.
 */
export function openExternalUrl(url: string, opts: OpenOptions = {}): void {
  if (typeof window === "undefined") return;
  opts.onOpen?.();
  // Attribute the click through the tracked hop without putting it in the
  // user's navigation path: PWA hand-off below still opens the store directly.
  if (opts.trackPath) {
    void fetch(opts.trackPath, {
      redirect: "manual",
      credentials: "include",
      signal: AbortSignal.timeout(5_000),
    }).catch(() => undefined);
  }

  const target = url;

  // 1) iOS installed PWA  -  hand off to the real Safari app.
  if (isStandalonePwa() && isIOS()) {
    const safari = target.replace(/^https:\/\//i, "x-safari-https://");
    try {
      window.location.href = safari;
      return;
    } catch {
      // Assigning location.href can throw when the navigation is refused; the anchor hand-off below still runs.
    }
  }

  // 2) Android  -  intent:// escapes the WebView to the browser or native app.
  if (isAndroid()) {
    try {
      const parsed = new URL(target);
      const path = `${parsed.pathname}${parsed.search}${parsed.hash}`;
      const intent =
        `intent://${parsed.host}${path}` +
        `#Intent;scheme=${parsed.protocol.replace(":", "")};` +
        `action=android.intent.action.VIEW;` +
        `category=android.intent.category.BROWSABLE;` +
        `S.browser_fallback_url=${encodeURIComponent(target)};end`;
      window.location.href = intent;
      return;
    } catch {
      // An unparsable URL or a refused intent hand-off falls through to the anchor click below, which every browser accepts.
    }
  }

  // 3) Desktop and browser tabs  -  a real new tab. Using an anchor with
  //    target=_blank is what actually escapes an iPhone PWA-less tab and
  //    every desktop browser popup blocker.
  const a = document.createElement("a");
  a.href = target;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

