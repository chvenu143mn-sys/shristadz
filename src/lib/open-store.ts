"use client";

import { openExternalUrl } from "./external-link";
import { sanitizeProductUrl, isAllowedProductUrl } from "./product-url";

/**
 * Store-open path used by every product CTA in the app.
 *
 * Opens the DECORATED store URL directly in the system browser / native app
 * via openExternalUrl  -  no same-origin hop, so it escapes the PWA.
 */
export function openStoreLink(rawUrl: string, productId?: string): void {
  const clean = sanitizeProductUrl(rawUrl);
  if (!clean || !isAllowedProductUrl(rawUrl)) return;

  let decorated = clean;
  try {
    const u = new URL(clean);
    u.searchParams.set("src", "getnayi");
    decorated = u.toString();
  } catch {
    // If the store URL cannot be parsed we open it undecorated rather than dropping the link.
  }

  openExternalUrl(decorated);
}
