import { withTimeout } from "@/lib/with-timeout";

/**
 * HaveIBeenPwned password check, via the k-anonymity range API.
 *
 * Supabase's own `password_hibp_enabled` flag is Pro-only (the Management API
 * answered 402 "available on Pro Plans and up" on the Hobby plan, 2026-10-28),
 * so breached-password protection is implemented here instead: signup, reset
 * and change all call `isBreachedPassword` before the password reaches GoTrue.
 *
 * Only the first 5 hex chars of the SHA-1 leave the server; the other 35 are
 * matched locally against the returned range, so the service never learns
 * which password was checked. `Add-Padding: true` keeps the response size
 * from hinting at the real count.
 *
 * Every failure path returns false (fail open): an outage at
 * api.pwnedpasswords.com must not block signups or lock people out of
 * changing a password.
 */

export const BREACHED_PASSWORD_ERROR =
  "That password has appeared in a data breach. Choose a different one.";

const RANGE_URL = "https://api.pwnedpasswords.com/range/";
const DEFAULT_TIMEOUT_MS = 1500;

export async function sha1Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/** Count for `suffix` in a `SUFFIX:COUNT` range body; 0 when absent or malformed. */
export function parseRange(body: string, suffix: string): number {
  const wanted = suffix.toUpperCase();
  for (const line of body.split(/\r?\n/)) {
    const colon = line.indexOf(":");
    if (colon < 1) continue;
    if (line.slice(0, colon).toUpperCase() !== wanted) continue;
    const count = Number.parseInt(line.slice(colon + 1), 10);
    return Number.isFinite(count) ? count : 0;
  }
  return 0;
}

export async function isBreachedPassword(
  password: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<boolean> {
  if (!password) return false;
  try {
    const result = await withTimeout(
      (async () => {
        const hash = await sha1Hex(password);
        const res = await fetch(RANGE_URL + hash.slice(0, 5), {
          headers: { "Add-Padding": "true", "User-Agent": "getnayi-password-check" },
          cache: "no-store",
        });
        if (!res.ok) return null;
        return { hash, body: await res.text() };
      })(),
      timeoutMs
    );
    if (!result) return false;
    return parseRange(result.body, result.hash.slice(5)) > 0;
  } catch {
    return false;
  }
}
