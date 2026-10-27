import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getFlowState, enforceFlow } from "@/lib/flow/server";
import ComparisonWorkbench from "@/app/temp-onboarding/ComparisonWorkbench";
import "@/app/temp-onboarding/temp-onboarding.css";
import "@/app/temp-onboarding/desktop/praised-desktop.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Welcome to Getnayi — Discovery Onboarding",
  description: "Curate your feed, claim your unique handle, and discover verified creator product reviews.",
  robots: { index: false, follow: false },
};

import type { CategoryItem, CreatorHighlight } from "@/app/temp-onboarding/types";

const FALLBACK_CATEGORIES: CategoryItem[] = [
  {
    id: "cat-1",
    name: "Fashion & Fits",
    slug: "fashion",
    desc: "Streetwear, styling & fits",
    imageUrl: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-2",
    name: "Tech & Gadgets",
    slug: "tech",
    desc: "Setups, audio & phones",
    imageUrl: "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-3",
    name: "Clean Beauty",
    slug: "beauty",
    desc: "Skincare, routines & glow",
    imageUrl: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-4",
    name: "Kicks & Drops",
    slug: "streetwear",
    desc: "Sneakers, grails & restocks",
    imageUrl: "https://images.unsplash.com/photo-1552346154-21d32810aba3?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-5",
    name: "Gym & Fitness",
    slug: "fitness",
    desc: "Activewear, gear & lifts",
    imageUrl: "https://images.unsplash.com/photo-1517838277536-f5f99be501cd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-6",
    name: "Coffee & Food",
    slug: "food",
    desc: "Brews, roasts & snacks",
    imageUrl: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-7",
    name: "Gaming Setups",
    slug: "gaming",
    desc: "RGB, peripherals & audio",
    imageUrl: "https://images.unsplash.com/photo-1538481199705-c710c4e965fc?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-8",
    name: "Travel & EDC",
    slug: "travel",
    desc: "Bags, minimal & cameras",
    imageUrl: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-9",
    name: "Home & Desk",
    slug: "home",
    desc: "Lighting, plants & spaces",
    imageUrl: "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=600&auto=format&fit=crop&q=80",
  },
  {
    id: "cat-10",
    name: "Accessories",
    slug: "accessories",
    desc: "Watches, jewelry & EDC",
    imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80",
  },
];

const FALLBACK_CREATORS: CreatorHighlight[] = [
  {
    handle: "ananya_style",
    name: "Ananya Sharma",
    avatarUrl: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80",
    specialty: "Fashion & Minimal Fits",
    videoTitle: "Oversized Linen Shirt Review",
    videoThumbnail: "https://images.unsplash.com/photo-1489987707025-afc232f7ea0f?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "kabir_tech",
    name: "Kabir Sengupta",
    avatarUrl: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80",
    specialty: "Tech & Audio Setups",
    videoTitle: "Best Wireless ANC Headphones 2026",
    videoThumbnail: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&auto=format&fit=crop&q=80",
  },
  {
    handle: "priya_glow",
    name: "Priya Mukherjee",
    avatarUrl: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80",
    specialty: "Clean Skincare Finds",
    videoTitle: "Glass Skin Serum 30-Day Results",
    videoThumbnail: "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&auto=format&fit=crop&q=80",
  },
];

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const pathname = (await headers()).get("x-pathname") ?? "/onboarding";
  await enforceFlow(pathname);

  const params = searchParams ? await searchParams : {};
  const view = typeof params?.view === "string" ? params.view : null;
  const isPreview = params?.preview === "true" || params?.preview === "1";

  const headersList = await headers();
  const userAgent = headersList.get("user-agent") || "";
  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(userAgent);
  const initialDevice: "desktop" | "mobile" =
    view === "mobile" ? "mobile" : view === "desktop" ? "desktop" : isMobile ? "mobile" : "desktop";

  const [state, supabase] = await Promise.all([getFlowState(), createClient()]);

  let categories: CategoryItem[] = FALLBACK_CATEGORIES;
  let creators: CreatorHighlight[] = FALLBACK_CREATORS;

  try {
    const [categoryResult, creatorVideoResult] = await Promise.all([
      supabase
        .from("Category")
        .select("id, name, slug, imageUrl, icon")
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
      categories = categoryResult.data.map((c, i) => {
        const fallback = FALLBACK_CATEGORIES[i % FALLBACK_CATEGORIES.length];
        return {
          id: c.id,
          name: c.name,
          slug: c.slug,
          desc: c.desc ?? fallback?.desc ?? "Curated discovery",
          imageUrl: c.imageUrl || fallback?.imageUrl || null,
          iconName: c.icon || fallback?.iconName || "Sparkles",
        };
      });
    }

    if (creatorVideoResult.data && creatorVideoResult.data.length > 0) {
      const list: CreatorHighlight[] = [];
      const seen = new Set<string>();
      for (const row of creatorVideoResult.data) {
        const c = row.creator;
        if (c && !seen.has(c.username)) {
          seen.add(c.username);
          list.push({
            handle: c.username,
            name: (c as { name?: string }).name || c.username,
            avatarUrl: c.image ?? null,
            specialty: "Verified Creator",
            videoTitle: row.title,
            videoThumbnail: row.thumbnailUrl ?? null,
          });
        }
      }
      if (list.length > 0) {
        creators = list.slice(0, 4);
      }
    }
  } catch {
    // If Supabase query fails, gracefully use fallback data
  }

  return (
    <ComparisonWorkbench
      categories={categories}
      creators={creators}
      initialDevice={initialDevice}
      initialUsername={state.username ?? ""}
      initialName={state.name ?? ""}
      initialAvatarUrl={state.image ?? null}
      showPreviewBar={false}
      showSwitcher={false}
    />
  );
}