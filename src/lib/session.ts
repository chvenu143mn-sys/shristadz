import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { recallFlowProfile, verifyAuthUser } from "@/lib/supabase/auth-user-cache";
import { isReservedUsername } from "@/lib/validate";
import { cache } from "react";
import { beginRenderTiming } from "@/lib/server-timing-render";

export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  username: string;
  image: string | null;
  isVerified: boolean;
};

export type CurrentUserWithAuth = CurrentUser & {
  // react-doctor-disable-next-line supabase-client-owned-authz-field  -  server-only: role is read from DB
  role: string;
  // react-doctor-disable-next-line supabase-client-owned-authz-field  -  server-only: isAdmin is read from DB
  isAdmin: boolean;
  auth?: CurrentUserAuth;
};

export type CurrentUserAuth = {
  identities: Array<{ provider: string; identityProvider: string | null }>;
  appProvider: string | null;
};

export const getCurrentUser = cache(
  async function getCurrentUser(
    supabase?: SupabaseClient
  ): Promise<CurrentUserWithAuth | null> {
    try {
      const sb = supabase ?? (await createClient());
      // Two reads, both resolved once per request no matter who asks first
      // (PERF-004). The GoTrue verification is SHARED with getFlowState: the
      // App Router renders this page and the (main) layout concurrently, so
      // whichever reaches auth.getUser() first would otherwise leave the other
      // paying a second round-trip for the same verified answer.
      //
      // The profile read is served by get_my_flow_state's row when the flow gate
      // resolved first: that RPC is SECURITY DEFINER, returns every column
      // get_my_auth_profile returns, and read the same User row under the same
      // auth.uid() scope. Any miss  -  API route, unauthenticated, degraded flow,
      // or the page having simply run first  -  still issues the RPC.
      const handedOverProfile = recallFlowProfile(sb);
      const [{ data: authData, error: authErr }, { data, error }] = await Promise.all([
        verifyAuthUser(sb),
        handedOverProfile
          ? Promise.resolve({ data: [handedOverProfile], error: null })
          : sb.rpc("get_my_auth_profile"),
      ]);
      const authUser = authData?.user ?? null;
      // Same x-gn-rid as getFlowState's scope, so this lands on the same store.
      (await beginRenderTiming())?.mark(
        "session_reads_resolved",
        handedOverProfile ? "profile served from flow row" : "get_my_auth_profile resolved"
      );
      if (authErr || !authUser?.email) return null;

      const auth: CurrentUserAuth = {
        identities: (authUser.identities ?? []).map((i) => ({
          provider: i.provider,
          identityProvider: i.identity_data?.provider ?? null,
        })),
        appProvider: authUser.app_metadata?.provider ?? null,
      };

      // ponytail: RLS/permission errors must NOT look like logout  -  propagate.
      if (error) throw error;
      if (data && data.length > 0) return { ...(data[0] as CurrentUserWithAuth), auth };

      // ponytail: profiles are created by the on_auth_user_created trigger (handle_new_user).
      // This insert fallback is best-effort only: client roles have no INSERT grant on User
      // and the table requires NOT NULL columns we don't set, so permission/constraint errors
      // are expected and must not surface as a 500.
      const base = authUser.email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "") || "user";
      const start = isReservedUsername(base) ? 1 : 0;
      let claimed = false;
      for (let i = start; i < start + 12; i++) {
        const username = i === 0 ? base : `${base}${i}`;
        if (isReservedUsername(username)) continue;
        const { error: insErr } = await sb.from("User").insert({
          id: authUser.id,
          email: authUser.email,
          username,
          name: authUser.user_metadata?.name ?? authUser.user_metadata?.full_name ?? username,
          image: authUser.user_metadata?.avatar_url ?? null,
          updatedAt: new Date().toISOString(),
        });
        if (!insErr) {
          claimed = true;
          break;
        }
        const msg = insErr.message;
        if (msg.includes("permission denied") || msg.includes("null value") || msg.includes("username") || msg.includes("duplicate") || msg.includes("already exists")) continue;
        throw insErr;
      }
      if (!claimed) return null;

      const { data: created } = await sb.rpc("get_my_auth_profile");
      const row = created && created.length > 0 ? (created[0] as CurrentUserWithAuth) : null;
      return row ? { ...row, auth } : null;
    } catch (err) {
      console.error("[getCurrentUser]", err instanceof Error ? err.message : String(err));
      throw err;
    }
  }
);

export async function requireAuth(): Promise<CurrentUserWithAuth> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Unauthorized");
  return user;
}

export async function requireAdmin(): Promise<CurrentUserWithAuth> {
  const user = await requireAuth();
  if (!user.isAdmin && user.role !== "ADMIN") throw new Error("Forbidden");
  return user;
}

export async function requireRole(...roles: string[]): Promise<CurrentUserWithAuth> {
  const user = await requireAuth();
  if (!roles.includes(user.role)) throw new Error("Forbidden");
  return user;
}
