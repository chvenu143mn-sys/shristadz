"use server";
import { createClient } from "@/lib/supabase/server";
import { headers } from "next/headers";
import { ipKeyFromHeaders, rateLimit } from "@/lib/rate-limit";

export type LifecycleResult = { ok: boolean; error?: string; purgeAt?: string };

const LIFECYCLE_LIMIT = { limit: 10, windowMs: 3600_000 } as const;

async function lifecycleRateLimited(prefix: string): Promise<boolean> {
  const hdrs = await headers();
  const ip = ipKeyFromHeaders(hdrs);
  const res = await rateLimit({ key: `${prefix}:${ip}`, ...LIFECYCLE_LIMIT });
  return !res.ok;
}

export async function requestAccountDeletion(reason?: string): Promise<LifecycleResult> {
  if (await lifecycleRateLimited("acct-del-req")) return { ok: false, error: "Too many attempts. Try again later." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_account_deletion", { p_reason: reason ?? undefined });
  if (error || !rpcOk(data)) {
    return { ok: false, error: friendlyRpcError(error?.message) };
  }
  return { ok: true, purgeAt: (data as { purgeAt?: string } | null)?.purgeAt };
}

export async function cancelAccountDeletion(): Promise<LifecycleResult> {
  if (await lifecycleRateLimited("acct-del-cancel")) return { ok: false, error: "Too many attempts. Try again later." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("cancel_account_deletion");
  if (error || !rpcOk(data)) return { ok: false, error: friendlyRpcError(error?.message) };
  return { ok: true };
}

export async function deactivateMyAccount(): Promise<LifecycleResult> {
  if (await lifecycleRateLimited("acct-deact")) return { ok: false, error: "Too many attempts. Try again later." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("deactivate_my_account");
  if (error || !rpcOk(data)) return { ok: false, error: friendlyRpcError(error?.message) };
  return { ok: true };
}

export async function reactivateMyAccount(): Promise<LifecycleResult> {
  if (await lifecycleRateLimited("acct-react")) return { ok: false, error: "Too many attempts. Try again later." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reactivate_my_account");
  if (error || !rpcOk(data)) return { ok: false, error: friendlyRpcError(error?.message) };
  return { ok: true };
}

export async function getMyAccountStatus(): Promise<{ accountStatus: string; purgeAt: string | null } | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_account_status");
  if (error || !data) return null;
  const payload = data as { accountStatus: string; purgeAt: string | null };
  return { accountStatus: payload.accountStatus, purgeAt: payload.purgeAt };
}

function rpcOk(data: unknown): boolean {
  return !!((data as { ok?: unknown } | null)?.ok);
}

function friendlyRpcError(message?: string): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("unauthorized")) return "You need to sign in again.";
  if (m.includes("already requested")) return "Deletion is already scheduled for this account.";
  if (m.includes("no deletion pending")) return "No deletion is scheduled.";
  if (m.includes("not deactivated")) return "Account is not deactivated.";
  if (m.includes("invalid state")) return "This account can't be deactivated right now.";
  if (m.includes("not found")) return "Account not found.";
  return "Something went wrong. Try again.";
}
