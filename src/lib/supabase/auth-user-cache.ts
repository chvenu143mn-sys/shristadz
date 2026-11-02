import "server-only";
import { cache } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";

// A verified (non-error) getUser()/refreshSession() answer, normalised to the
// shape getCurrentUser() consumes.
export type VerifiedAuthUser = { data: { user: User | null }; error: null };

/**
 * The profile columns `get_my_auth_profile()` returns  -  a selection of what
 * `get_my_flow_state()` already returned from the same row.
 */
export type VerifiedFlowProfile = {
  id: string;
  email: string;
  username: string;
  name: string | null;
  image: string | null;
  role: string;
  isAdmin: boolean;
  isVerified: boolean;
};

type AuthUserLike = { data: { user: User | null }; error?: unknown };

// PERF-004: on an authenticated `(main)` render, getFlowState (root layout via
// enforceFlow) and getCurrentUser (per-section layout guards) each called
// supabase.auth.getUser()  -  two GoTrue round-trips for one verified answer.
// This hands the FIRST verified result to the second caller within a single
// request render.
//
// Three invariants make this safe:
//   1. The store is React-cache() scoped, keyed on the Supabase client
//      instance. Outside a render there is no dispatcher and cache() returns a
//      fresh object every call  -  so this degrades to a no-op (never a
//      cross-request leak) in route handlers.
//   2. Only SUCCESSFUL results are remembered. getFlowState's expired-token
//      path (refreshSession) must stay able to replace a failed getUser  -  a
//      failure is never cached, so getCurrentUser still re-verifies itself.
//   3. `inFlight` is what makes it order-INDEPENDENT. The App Router renders a
//      route's layouts and its page concurrently, so on this route the page's
//      getCurrentUser() reaches auth.getUser() FIRST  -  long before the layout's
//      getFlowState() has an answer to hand over. Remembering only the settled
//      result left that ordering paying two GoTrue round-trips. Sharing the
//      pending promise collapses them into one whichever caller gets there first.
const authUserStores = cache((sb: SupabaseClient) => ({
  result: undefined as VerifiedAuthUser | undefined,
  inFlight: undefined as Promise<AuthUserLike> | undefined,
}));

export function rememberAuthUser(sb: SupabaseClient, result: AuthUserLike): void {
  if (result.error || !result.data.user) return;
  const store = authUserStores(sb);
  store.result = { data: { user: result.data.user }, error: null };
  store.inFlight = undefined;
}

/**
 * Verify the session exactly once per request, whoever asks first.
 *
 * Returns the same `auth.getUser()` shape the caller used to invoke directly.
 * Only a SUCCESSFUL answer is retained. A failure is dropped whether it arrives
 * as a rejected promise or as the `{ data: { user: null }, error }` shape
 * supabase-js actually returns, so getFlowState's refreshSession() recovery can
 * still replace it and a later caller is free to re-verify.
 */
export function verifyAuthUser(sb: SupabaseClient): Promise<AuthUserLike> {
  const store = authUserStores(sb);
  if (store.result) return Promise.resolve(store.result);
  if (!store.inFlight) {
    store.inFlight = sb.auth.getUser().then(
      (result) => {
        if (!result.error && result.data?.user) {
          store.result = { data: { user: result.data.user }, error: null };
        } else {
          store.inFlight = undefined;
        }
        return result;
      },
      (err: unknown) => {
        // Rejected verifications must not be replayed to later callers.
        store.inFlight = undefined;
        throw err;
      }
    );
  }
  return store.inFlight;
}

// PERF-004 sibling: `get_my_flow_state()` is SECURITY DEFINER and returns every
// column `get_my_auth_profile()` returns  -  the same User row, the same
// auth.uid() scope, one round-trip apart in the same render. When the flow gate
// resolved first, its row answers getCurrentUser()'s read outright.
//
// Same two invariants as the store above: React-cache() scoped per render, and
// only a fully-resolved row is published (a degraded or missing row publishes
// nothing, leaving getCurrentUser() to issue its own RPC as before).
const flowProfileStores = cache((sb: SupabaseClient) => ({
  row: undefined as VerifiedFlowProfile | undefined,
}));

export function rememberFlowProfile(sb: SupabaseClient, row: VerifiedFlowProfile | null | undefined): void {
  if (!row?.id) return;
  flowProfileStores(sb).row = row;
}

export function recallFlowProfile(sb: SupabaseClient): VerifiedFlowProfile | undefined {
  return flowProfileStores(sb).row;
}
