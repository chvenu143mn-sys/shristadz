import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import type { OnboardingStep } from "@/lib/flow/state";
import OnboardingFlow from "@/features/auth/onboarding/OnboardingFlow";
import type { CategoryOption } from "@/features/auth/onboarding/InterestsScreen";
import type { CreatorTile } from "@/features/auth/onboarding/WelcomeScreen";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Welcome to Getnayi — Discovery Onboarding",
  description: "Curate your feed, claim your unique handle, and discover verified creator product reviews.",
  robots: { index: false, follow: false },
};

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const [state, supabase] = await Promise.all([getFlowState(), createClient()]);

  let categories: CategoryOption[] = [];
  const creators: CreatorTile[] = [];

  const { data: categoryResult } = await supabase
    .from("Category")
    .select("id, name, slug, imageUrl")
    .order("name", { ascending: true })
    .limit(20);

  if (categoryResult) {
    categories = categoryResult.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      imageUrl: c.imageUrl ?? null,
    }));
  }

  const { data: creatorVideoResult } = await supabase
    .from("Video")
    .select(`
      title,
      thumbnailUrl,
      creator:User!Video_creatorId_fkey(
        username,
        image,
        name
      )
    `)
    .eq("status", "PUBLISHED")
    .order("createdAt", { ascending: false })
    .limit(10);

  if (creatorVideoResult) {
    const seen = new Set<string>();
    for (const row of creatorVideoResult) {
      const c = row.creator;
      if (c && !seen.has(c.username)) {
        seen.add(c.username);
        creators.push({
          handle: c.username,
          imageUrl: c.image ?? null,
        });
      }
    }
  }

  const step = (state.onboardingStep as OnboardingStep) ?? "welcome";

  return (
    <OnboardingFlow
      resumeStep={step}
      username={state.username ?? null}
      categories={categories}
      creators={creators}
    />
  );
}