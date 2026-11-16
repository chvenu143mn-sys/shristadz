import "server-only";
import { createClient } from "@/lib/supabase/server";
import { cache } from "react";

/**
 * Content-as-data read helper. Reads PUBLISHED values only via the
 * get_published_content RPC, so drafts are never exposed to visitors.
 * Edits made in the admin CMS go live without a redeploy.
 */

const ALLOWED_KEY = /^[a-z0-9][a-z0-9._-]{2,120}$/;

export function isContentKey(key: string): boolean {
  return ALLOWED_KEY.test(key);
}

export const getContentEntries = cache(async function getContentEntries(keys: string[]): Promise<Record<string, string>> {
  const valid = keys.filter(isContentKey);
  if (valid.length === 0) return {};
  const supabase = await createClient();
  // The server-side read must never hang or throw: a Supabase network blip
  // would otherwise propagate out of this function (unhandled fetch rejection)
  // and fail the whole page render. Bound it with a deadline and fall back to
  // an empty map, as the callers' fallbacks expect.
  const CONTENT_READ_TIMEOUT_MS = 3000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      (supabase.rpc as any)("get_published_content", { p_keys: valid }),
      new Promise<{ data: null; error: Error }>((resolve) => {
        timer = setTimeout(() => resolve({ data: null, error: new Error("content read timed out") }), CONTENT_READ_TIMEOUT_MS);
      }),
    ]);
    if (result.error) {
      console.error("[content] read failed:", result.error.message);
      return {};
    }
    const map = (result.data ?? {}) as Record<string, string>;
    const out: Record<string, string> = {};
    for (const key of valid) {
      const value = map[key];
      if (typeof value === "string" && value.length > 0) out[key] = value;
    }
    return out;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[content] read failed:", message);
    return {};
  } finally {
    if (timer) clearTimeout(timer);
  }
});

/**
 * Returns the stored published value for `key`, or `fallback` when the entry is
 * missing or the read fails. Callers should ship sensible fallbacks so the app
 * keeps working even if the CMS is empty or unavailable.
 */
export async function getContent(key: string, fallback: string): Promise<string> {
  const entries = await getContentEntries([key]);
  return entries[key] ?? fallback;
}
