import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side under-18 check for gating contract surfaces (creator, brand,
 * checkout). Reads the account's birth date and returns true only when a
 * stored birth date exists and the age is under 18. Accounts with no birth
 * date (legacy) are treated as adults — the same behavior as the rest of the
 * app. Fail-open on read errors: a transient DB hiccup must never brick
 * checkout; the parent surfaces already fail loudly if the DB is down.
 */
export async function isMinorAccount(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("User")
      .select("birthDate")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data?.birthDate) return false;
    const d = new Date(data.birthDate);
    if (Number.isNaN(d.getTime())) return false;
    const now = new Date();
    let age = now.getUTCFullYear() - d.getUTCFullYear();
    const m = now.getUTCMonth() - d.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
    return age < 18;
  } catch {
    return false;
  }
}

export const GUARDIAN_CONFIRMATION_CODE = "GUARDIAN_CONFIRMATION_REQUIRED";
export const GUARDIAN_CONFIRMATION_MESSAGE = "Guardian confirmation is required before you can continue.";
