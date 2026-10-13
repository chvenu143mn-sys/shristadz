import "server-only";
import { cache } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";

// A verified (non-error) getUser()/refreshSession() answer, normalised to the
// shape getCurrentUser() consumes.
export type VerifiedAuthUser = { data: { user: User | null }; error: null };

type AuthUserLike = { data: { user: User | null }; error?: unknown };

// PERF-004: on an authenticated `(main)` render, getFlowState (root layout via
// enforceFlow) and getCurrentUser (per-section layout guards) each called
// supabase.auth.getUser() — two GoTrue round-trips for one verified answer.
// This hands the FIRST verified result to the second caller within a single
// request render.
//
// Two invariants make this safe:
//   1. The store is React-cache() scoped, keyed on the Supabase client
//      instance. Outside a render there is no dispatcher and cache() returns a
//      fresh object every call — so this degrades to a no-op (never a
//      cross-request leak) in route handlers.
//   2. Only SUCCESSFUL results are remembered. getFlowState's expired-token
//      path (refreshSession) must stay able to replace a failed getUser — a
//      failure is never cached, so getCurrentUser still re-verifies itself.
const authUserStores = cache((sb: SupabaseClient) => ({
  result: undefined as VerifiedAuthUser | undefined,
}));

export function rememberAuthUser(sb: SupabaseClient, result: AuthUserLike): void {
  if (result.error || !result.data.user) return;
  authUserStores(sb).result = { data: { user: result.data.user }, error: null };
}

export function recallAuthUser(sb: SupabaseClient): VerifiedAuthUser | undefined {
  return authUserStores(sb).result;
}
