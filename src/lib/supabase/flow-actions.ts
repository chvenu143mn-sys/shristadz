"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database.types";
import { getFlowState } from "@/lib/flow/server";
import { postAuthDestination, resolveDestination, type FlowState, type OnboardingStep } from "@/lib/flow/state";

/**
 * Flow-state mutations. Each one goes through an auth-scoped, security-definer
 * RPC that is pinned to auth.uid(), so a client can never write onboarding or
 * creator state for another user, and can never forge entitlement  -  plan and
 * quota remain server-owned and read-only from here.
 */

export type FlowActionResult = {
  ok: boolean;
  error?: string;
  /** Canonical next destination, computed from the post-write authoritative state. */
  destination?: string | null;
};

const STEP_IDS: ReadonlySet<string> = new Set<OnboardingStep>(["welcome", "interests", "username", "creator-intent"]);

function validProfile(profile: unknown): Record<string, unknown> | null {
  if (profile === null || profile === undefined) return null;
  if (typeof profile !== "object" || Array.isArray(profile)) return null;
  const p = profile as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  if (typeof p.skinType === "string" || p.skinType === null) out.skinType = p.skinType ?? null;
  if (Array.isArray(p.concerns)) {
    out.concerns = p.concerns.filter((c): c is string => typeof c === "string").slice(0, 10);
  }
  if (typeof p.budget === "string" || p.budget === null) out.budget = p.budget ?? null;
  return Object.keys(out).length > 0 ? out : null;
}

function validContentPreferences(prefs: unknown): string[] | null {
  if (prefs === null || prefs === undefined) return null;
  if (!Array.isArray(prefs)) return null;
  const valid = new Set(["REVIEW", "DUPE", "HAUL", "GRWM", "TUTORIAL", "DEMO"]);
  const filtered = prefs.filter((p): p is string => typeof p === "string" && valid.has(p));
  return filtered.length > 0 ? filtered : null;
}

function validCategorySlugs(slugs: unknown): string[] | null {
  if (slugs === null || slugs === undefined) return null;
  if (!Array.isArray(slugs)) return null;
  const filtered = slugs
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(s));
  const unique = Array.from(new Set(filtered)).slice(0, 12);
  return unique.length > 0 ? unique : null;
}

export async function completeOnboarding(
  profile?: unknown,
  username?: string,
  contentPreferences?: unknown,
  categories?: unknown,
): Promise<FlowActionResult> {
  const supabase = await createClient();
  const args: Record<string, unknown> = {};
  const profileArg = validProfile(profile) ?? undefined;
  if (profileArg !== undefined) args.p_profile = profileArg as unknown as Json;
  const usernameArg = username?.trim() || undefined;
  if (usernameArg !== undefined) args.p_username = usernameArg;
  const prefsArg = validContentPreferences(contentPreferences) ?? undefined;
  if (prefsArg !== undefined) args.p_content_preferences = prefsArg;
  const categoriesArg = validCategorySlugs(categories) ?? undefined;
  if (categoriesArg !== undefined) args.p_categories = categoriesArg;
  const { error } = await supabase.rpc("complete_my_onboarding", args);
  if (error) {
    console.error("[flow] complete_my_onboarding failed:", error.message);
    return { ok: false, error: "We couldn't save your preferences. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, destination: nextDestinationFor(await getFlowState()) };
}

export async function saveOnboardingStep(step: string): Promise<FlowActionResult> {
  if (!STEP_IDS.has(step)) return { ok: false, error: "Unknown onboarding step." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_onboarding_step", { p_step: step });
  if (error) {
    console.error("[flow] set_my_onboarding_step failed:", error.message);
    return { ok: false, error: "We couldn't save your progress." };
  }
  return { ok: true };
}

const INTENTS = new Set(["CREATOR", "BRAND"]);

export async function saveOnboardingIntent(intent: "CREATOR" | "BRAND" | null): Promise<FlowActionResult> {
  if (intent !== null && !INTENTS.has(intent)) return { ok: false, error: "Unknown intent." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_onboarding_intent", { p_intent: intent as unknown as string });
  if (error) {
    console.error("[flow] set_my_onboarding_intent failed:", error.message);
    return { ok: false, error: "We couldn't save your choice." };
  }
  return { ok: true };
}

export async function saveCreatorProfile(input: {
  displayName: string;
  tagline?: string | null;
  categoryId?: string | null;
  socialLinks?: Record<string, string> | null;
}): Promise<FlowActionResult> {
  const displayName = String(input.displayName ?? "").trim();
  if (!displayName) return { ok: false, error: "Enter a display name." };
  if (displayName.length > 60) return { ok: false, error: "Use at most 60 characters." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_my_creator_profile", {
    p_display_name: displayName,
    p_tagline: input.tagline?.trim() ? input.tagline.trim().slice(0, 120) : undefined,
    p_category_id: input.categoryId ?? undefined,
    p_social_links: input.socialLinks ?? null,
  });
  if (error) {
    console.error("[flow] save_my_creator_profile failed:", error.message);
    return { ok: false, error: "We couldn't save your creator profile. Please try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true, destination: nextDestinationFor(await getFlowState()) };
}

function nextDestinationFor(state: FlowState): string | null {
  return resolveDestination(state, "/creator/workspace") ?? null;
}

/**
 * The ONE post-authentication destination decision.
 *
 * Login and signup used to compute this from a localStorage `onboarded` flag,
 * which is why a brand-new browser (no storage) sent an already-onboarded user
 * through /onboarding again and again. The answer now comes from authoritative
 * server state, so it is the same answer no matter which device or tab asks.
 */
export async function resolvePostAuthDestination(requested?: string | null): Promise<string> {
  const state = await getFlowState();
  if (state.status === "AUTH_ERROR") {
    // Never bounce to login on an unresolved read; /feed is public and the
    // server guard will re-route once state is readable again.
    console.error("[flow] post-auth destination unresolved:", state.error);
    return "/feed";
  }
  return postAuthDestination(state, requested ?? null);
}
