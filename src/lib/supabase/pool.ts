import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";

const PRIMARY_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const READ_REPLICA_URL = process.env.NEXT_PUBLIC_SUPABASE_READ_REPLICA_URL ?? "";
const POOLER_URL = process.env.SUPABASE_POOLER_URL ?? "";

export function getSupabaseUrl(opts?: { readReplica?: boolean }): string {
  if (opts?.readReplica && READ_REPLICA_URL) return READ_REPLICA_URL;
  if (POOLER_URL) return POOLER_URL;
  return PRIMARY_URL;
}

export function isReadReplicaConfigured(): boolean {
  return Boolean(READ_REPLICA_URL);
}

export function isPoolerConfigured(): boolean {
  return Boolean(POOLER_URL);
}

async function createPooledClientImpl() {
  const cookieStore = await cookies();
  const url = getSupabaseUrl();
  return createServerClient(url, ANON_KEY, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll(cookiesToSet) {
        // A refreshed session cookie that cannot be written leaves the user on a
        // stale session with no visible failure  -  surface it instead of dropping.
        try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch (err) { console.error("[supabase/pool] cookie write failed:", err); }
      },
    },
  });
}

export const createPooledClient = cache(createPooledClientImpl);

export async function createReadReplicaClient() {
  if (!READ_REPLICA_URL) return createPooledClientImpl();
  const cookieStore = await cookies();
  return createServerClient(READ_REPLICA_URL, ANON_KEY, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll(cookiesToSet) {
        try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); }
        catch (err) { console.error("[supabase/pool] replica cookie write failed:", err); }
      },
    },
  });
}
