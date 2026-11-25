export function turnstileConfigured(): boolean {
  return !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !!process.env.TURNSTILE_SECRET_KEY;
}

/** Opt-in hard enforcement for spam-prone write endpoints. "1" means a valid
 *  token is mandatory; a missing secret then fails closed instead of passing. */
export function turnstileEnforced(): boolean {
  return process.env.TURNSTILE_ENFORCE === "1";
}

/**
 * Permanent, distinguishable failure reasons for form handlers. Three states:
 * - null: verification itself decides (configured, token present).
 * - "misconfigured": secret set without a site key  -  the widget can never
 *   render, so every attempt would fail invisibly. Server must say so.
 * - "missing": secret set but no token arrived  -  the widget never rendered
 *   (blocked script, ad-blocker, JS off). Tell the user to reload, not that
 *   they failed a human check.
 * Unset secret = pass-through everywhere (local/dev).
 */
export function turnstileBlockedReason(token: string | null): "misconfigured" | "missing" | null {
  if (!process.env.TURNSTILE_SECRET_KEY) return turnstileEnforced() ? "misconfigured" : null;
  if (!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) return "misconfigured";
  if (!token) return "missing";
  return null;
}

export async function verifyTurnstileToken(token: string | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // Not configured → bot protection is off, unless enforcement was explicitly
  // requested. Enforcement with no secret must fail closed, never silently pass.
  if (!secret) return !turnstileEnforced();
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return !!json?.success;
  } catch {
    return false;
  }
}