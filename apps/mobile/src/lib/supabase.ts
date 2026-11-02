import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseEnv, SUPABASE_ANON_KEY, SUPABASE_URL } from "./env";

let client: SupabaseClient | null = null;

/**
 * Shared Supabase client for the mobile app.
 *
 * - Uses the anon key (public) with the user's session attached at request
 *   time. All device-registration and notification RPCs derive the user from
 *   `auth.uid()` server-side; a client-supplied user id is never trusted.
 * - `auth.getSession()` / `auth.onAuthStateChange()` drive session lifecycle.
 */
export function getSupabase(): SupabaseClient {
  if (!client) {
    requireSupabaseEnv();
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}
