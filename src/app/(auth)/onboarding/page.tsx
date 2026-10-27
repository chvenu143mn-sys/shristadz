import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { enforceFlow, getFlowState } from "@/lib/flow/server";
import OnboardingFlow from "@/features/auth/onboarding/OnboardingFlow";
import type { CategoryOption } from "@/features/auth/onboarding/InterestsScreen";
import type { CreatorTile } from "@/features/auth/onboarding/WelcomeScreen";
import "@/features/auth/auth.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Welcome to Getnayi — Complete Your Profile",
  description: "Curate your feed, claim your unique handle, and discover verified creator product reviews.",
  robots: { index: false, follow: false },
};

const FALLBACK_CATEGORIES: CategoryOption[] = [
  {
    id: "cat-1",
    name: "Fashion & Fits",
    slug: "fashion",
    imageUrl: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-2",
    name: "Tech & Gadgets",
    slug: "tech",
    imageUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-3",
    name: "Clean Beauty",
    slug: "beauty",
    imageUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-4",
    name: "Kicks & Drops",
    slug: "streetwear",
    imageUrl: "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-5",
    name: "Gym & Fitness",
    slug: "fitness",
    imageUrl: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-6",
    name: "Coffee & Food",
    slug: "food",
    imageUrl: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-7",
    name: "Gaming Setups",
    slug: "gaming",
    imageUrl: "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-8",
    name: "Travel & EDC",
    slug: "travel",
    imageUrl: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-9",
    name: "Home & Desk",
    slug: "home",
    imageUrl: "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-10",
    name: "Accessories",
    slug: "accessories",
    imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80",
  },
];

const FALLBACK_CREATORS: CreatorTile[] = [
  {
    handle: "ananya_style",
    imageUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
  },
  {
    handle: "kabir_tech",
    imageUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
  },
  {
    handle: "priya_glow",
    imageUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80",
  },
];

export default async function OnboardingPage() {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const [state, supabase] = await Promise.all([getFlowState(), createClient()]);

  let categories: CategoryOption[] = FALLBACK_CATEGORIES;
  let creators: CreatorTile[] = FALLBACK_CREATORS;

  try {
    const [categoryResult, creatorVideoResult] = await Promise.all([
      supabase
        .from("Category")
        .select("id, name, slug, imageUrl")
        .order("name", { ascending: true })
        .limit(20),
      supabase
        .from("Video")
        .select("id, title, thumbnailUrl, creator:User!Video_creatorId_fkey(username, image, name)")
        .eq("status", "PUBLISHED")
        .order("createdAt", { ascending: false })
        .limit(10),
    ]);

    if (categoryResult.data && categoryResult.data.length > 0) {
      categories = categoryResult.data.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        imageUrl: c.imageUrl ?? null,
      }));
    }

    if (creatorVideoResult.data && creatorVideoResult.data.length > 0) {
      const creatorMap = new Map<string, CreatorTile>();
      for (const row of creatorVideoResult.data) {
        if (row.creator?.username && !creatorMap.has(row.creator.username)) {
          creatorMap.set(row.creator.username, {
            handle: row.creator.username,
            imageUrl: row.creator.image ?? null,
          });
        }
      }
      if (creatorMap.size > 0) {
        creators = Array.from(creatorMap.values()).slice(0, 3);
      }
    }
  } catch {
    // Gracefully fall back to static data
  }

  const resumeStep = state.nextOnboardingStep ?? "welcome";

  return (
    <OnboardingFlow
      resumeStep={resumeStep}
      username={state.username}
      categories={categories}
      creators={creators}
    />
  );
}