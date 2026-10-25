import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import OnboardingFlow from "@/features/auth/onboarding/OnboardingFlow";
import type { CategoryOption } from "@/features/auth/onboarding/InterestsScreen";
import type { CreatorTile } from "@/features/auth/onboarding/WelcomeScreen";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

/**
 * Onboarding is a server-enforced flow, not a client preference screen.
 *
 *  - a user who already finished is redirected to their canonical home, so a
 *    completed account can never be trapped here;
 *  - a user who has not finished is sent to the exact step they left off on, so
 *    an interrupted onboarding resumes instead of restarting;
 *  - surfaces render LIVE data or nothing: categories come from the Category
 *    table (no hardcoded list) and welcome tiles come from real published-video
 *    creators, deduped and reordered by a UTC-date-seeded shuffle (no random
 *    module import - the same day shows the same trio on every server).
 */
export default async function OnboardingPage() {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const [state, supabase] = await Promise.all([getFlowState(), createClient()]);

  const [categoryResult, creatorVideoResult] = await Promise.all([
    supabase
      .from("Category")
      .select("id, name, slug, imageUrl")
      .order("name", { ascending: true })
      .limit(12),
    supabase
      .from("Video")
      .select("creator:User!Video_creatorId_fkey(username, image)")
      .eq("status", "PUBLISHED")
      .order("createdAt", { ascending: false })
      .limit(40),
  ]);

  const categories: CategoryOption[] = (categoryResult.data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    imageUrl: c.imageUrl ?? null,
  }));

  const seenHandles = new Set<string>();
  const creatorPool: CreatorTile[] = [];
  for (const row of creatorVideoResult.data ?? []) {
    const creator = row.creator;
    if (creator && !seenHandles.has(creator.username)) {
      seenHandles.add(creator.username);
      creatorPool.push({ handle: creator.username, imageUrl: creator.image ?? null });
    }
  }
  const creators = shuffleDeterministic(creatorPool, utcDaySeed()).slice(0, 3);

  return (
    <OnboardingFlow
      resumeStep={state.nextOnboardingStep ?? "welcome"}
      username={state.username}
      categories={categories}
      creators={creators}
    />
  );
}

function utcDaySeed(now = new Date()): number {
  return Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

function shuffleDeterministic<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
