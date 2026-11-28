import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

// The cookie-backed client (`@/lib/supabase/server`) only honours the Supabase
// auth cookies. Native clients (apps/mobile) authenticate with
// `Authorization: Bearer <access_token>` instead, so routes that must serve
// them need a client that forwards that header. Keep this helper tiny: it is
// the ONLY place a bearer token is turned into a Supabase session.

export function readBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header) return null;

  const match = /^bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return null;

  const token = match[1].trim();
  // A JWT is three dot-separated segments; anything shorter is not a session.
  if (token.length < 40 || token.split(".").length !== 3) return null;
  return token;
}

export function createBearerClient(token: string): SupabaseClient<Database> {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: {
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    }
  );
}
