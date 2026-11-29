import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { getBrandFeaturesEnabled } from "@/lib/brand-features";
import { apiBrandCard, apiVideo, type RawBrand, type RawVideo } from "@/features/feed/mappers";
import { LoadError } from "@/components/states/LoadError";
import BrandClient from "./BrandClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { alternates: { canonical: `/brand/${id}` } };
}

export default async function BrandProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) notFound();

  const supabase = await createClient();
  if (!(await getBrandFeaturesEnabled(supabase))) notFound();

  const viewer = await getCurrentUser(supabase);

  const [{ data: brand, error: brandError }, { data: feed, error: videosError }] = await Promise.all([
    supabase.rpc("get_user_profile", { p_user_id: id }),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  // A failed request is not a missing brand: keep the page and offer retry.
  if (brandError) {
    console.error("[brand/[id]] get_user_profile failed:", brandError.message);
    return (
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
        <LoadError title="We couldn't load this brand" description="Something went wrong while fetching this profile. Check your connection and try again." />
      </div>
    );
  }

  // Confirmed empty result: the brand does not exist.
  if (!brand) notFound();

  if (videosError) {
    console.error("[brand/[id]] get_feed_videos failed:", videosError.message);
  }

  const initialFollowing = Boolean((brand as { isFollowing?: unknown } | null)?.isFollowing);

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <BrandClient
        brand={apiBrandCard(brand as unknown as RawBrand)}
        videos={((feed as { videos?: RawVideo[] } | null)?.videos ?? []).map(apiVideo)}
        viewerId={viewer?.id ?? null}
        initialFollowing={initialFollowing}
      />
    </div>
  );
}
