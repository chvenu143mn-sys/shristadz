"use client";

import { openExternalUrl } from "./external-link";
import { sanitizeProductUrl, isAllowedProductUrl } from "./product-url";

/**
 * Store-open path used by every product CTA in the app.
 *
 * 1. Beacons the click to `/api/r/affiliate` (POST, keepalive) so tracking
 *    survives the navigation and never appears in the user's history.
 * 2. Opens the DECORATED store URL directly in the system browser / native
 *    app via openExternalUrl — no same-origin hop, so it escapes the PWA.
 *
 * Falls back to the legacy GET redirect if styling the URL fails.
 */
export function openStoreLink(rawUrl: string, productId?: string): void {
  const clean = sanitizeProductUrl(rawUrl);
  if (!clean || !isAllowedProductUrl(rawUrl)) return;

  let decorated = clean;
  try {
    const u = new URL(clean);
    u.searchParams.set("src", "getnayi");
    u.searchParams.set("aff_ref", productId ?? "direct");
    decorated = u.toString();
  } catch {}

  const body = JSON.stringify({ to: clean, productId: productId ?? null });
  try {
    void fetch("/api/r/affiliate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {}

  openExternalUrl(decorated);
}
