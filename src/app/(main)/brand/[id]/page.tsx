import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { apiBrandCard, apiVideo, type RawBrand, type RawVideo } from "@/features/feed/mappers";
import BrandClient from "./BrandClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { alternates: { canonical: `/brand/${id}` } };
}

export default async function BrandProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) {
    return <BrandClient brand={null} videos={[]} viewerId={null} initialFollowing={false} />;
  }

  const supabase = await createClient();
  const viewer = await getCurrentUser(supabase);

  const [{ data: brand, error: brandError }, { data: feed, error: videosError }] = await Promise.all([
    supabase.rpc("get_user_profile", { p_user_id: id }),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  if (brandError) {
    console.error("[brand/[id]] get_user_profile failed:", brandError.message);
    return <BrandClient brand={null} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }
  if (!brand) {
    return <BrandClient brand={null} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }

  if (videosError) {
    console.error("[brand/[id]] get_feed_videos failed:", videosError.message);
    return <BrandClient brand={apiBrandCard(brand as unknown as RawBrand)} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={Boolean((brand as { isFollowing?: unknown } | null)?.isFollowing)} />;
  }

  const initialFollowing = Boolean((brand as { isFollowing?: unknown } | null)?.isFollowing);

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 20px 80px", color: C.ink }}>
      <BrandClient
        brand={apiBrandCard(brand as unknown as RawBrand)}
        videos={((feed as { videos?: RawVideo[] } | null)?.videos ?? []).map(apiVideo)}
        viewerId={viewer?.id ?? null}
        initialFollowing={initialFollowing}
      />
    </div>
  );
}
