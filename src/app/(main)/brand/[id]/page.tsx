"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Share2, ExternalLink, Heart } from "lucide-react";
import { apiBrandCard, apiVideo } from "@/features/feed/mappers";
import type { Brand, VideoPost } from "@/types";
import { useShare } from "@/hooks/useShare";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

export default function BrandProfilePage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { id } = params;
  const router = useRouter();
  const share = useShare();
  const { toast } = useToast();
  const [brand, setBrand] = useState<Brand | null | undefined>(undefined);
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [following, setFollowing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/brands/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled || !json?.brand) return;
        setBrand(apiBrandCard(json.brand));
        setVideos((json.videos ?? []).map(apiVideo));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (brand === undefined) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-bg">
        <p className="text-caption text-ink-3">Loading…</p>
      </main>
    );
  }

  if (!brand) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-bg px-6 text-center">
        <p className="text-headline text-ink">Brand not found</p>
        <button onClick={() => router.back()} className="mt-4 text-caption font-semibold text-accent">
          Go back
        </button>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] pb-[calc(76px+env(safe-area-inset-bottom))]">
      <header
        className="sticky top-0 z-30 flex items-center gap-2 bg-bg/85 px-2 py-2.5 backdrop-blur-xl"
        style={{ paddingTop: "calc(10px + env(safe-area-inset-top))" }}
      >
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <ChevronLeft size={22} strokeWidth={1.75} />
        </button>
        <button
          type="button"
          aria-label="Share"
          onClick={() =>
            share({ title: `${brand.name} on Getnayi`, url: `${typeof window !== "undefined" ? window.location.href : ""}` })
          }
          className="ml-auto flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-white/8 hover:text-ink"
        >
          <Share2 size={18} strokeWidth={1.75} />
        </button>
      </header>

      <div className="flex flex-col items-center px-4 pb-2">
        <div className="relative">
          <Avatar src={brand.logoUrl} alt={brand.name} size={84} className="border-2 border-bg shadow-float" />
          {brand.verified && (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-bg bg-accent text-white">
              <VerifiedBadge size={14} />
            </span>
          )}
        </div>
        <h1 className="mt-3 flex items-center gap-2 text-title font-bold tracking-tight">
          {brand.name}
          {brand.verified && <VerifiedBadge size={15} />}
        </h1>
        <p className="mt-1 text-caption font-semibold text-accent">Verified Official Partner</p>
        <p className="mt-2 max-w-md text-center text-body leading-snug text-ink-2">{brand.description}</p>

        <div className="mt-4 flex w-full max-w-sm gap-2">
          <button
            type="button"
            onClick={() => {
              setFollowing((v) => !v);
              toast(following ? `Unfollowed ${brand.name}` : `Following ${brand.name}`);
            }}
            aria-pressed={following}
            className={cn(
              "flex-1 rounded-full py-2.5 text-label font-semibold transition-colors duration-state ease-calm active:scale-[0.98]",
              following ? "border border-line text-ink" : "bg-accent text-accent-ink"
            )}
          >
            {following ? "Following" : "Follow"}
          </button>
          <button
            type="button"
            onClick={() => {
              toast("Messaging coming soon");
            }}
            className="flex-1 rounded-full border border-line py-2.5 text-label font-semibold text-ink transition-colors duration-state ease-calm hover:bg-white/5 active:scale-[0.98]"
          >
            Message
          </button>
        </div>
      </div>

      <div className="mx-4 mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-rmd border border-line bg-surface p-3 text-center">
          <div className="text-headline font-bold tabular-nums text-ink">{brand.followers}</div>
          <div className="text-caption text-ink-3">Followers</div>
        </div>
        <div className="rounded-rmd border border-line bg-surface p-3 text-center">
          <div className="text-headline font-bold tabular-nums text-ink">{videos.length}+</div>
          <div className="text-caption text-ink-3">Videos</div>
        </div>
        <div className="rounded-rmd border border-line bg-surface p-3 text-center">
          <div className="text-headline font-bold tabular-nums text-ink">4.9</div>
          <div className="text-caption text-ink-3">Rating</div>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-1.5 border-b border-line px-4 pb-2">
        <Heart size={15} strokeWidth={1.75} className="text-ink-2" />
        <span className="text-caption font-medium text-ink-2">Product videos</span>
      </div>

      <div className="grid grid-cols-3 gap-0.5 pt-0.5">
        {videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => router.push(`/feed?v=${v.id}`)}
            className="group relative aspect-[3/4] overflow-hidden bg-surface-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.posterUrl} alt="" className="h-full w-full object-cover transition-transform duration-state ease-calm group-active:scale-[0.98]" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
              <p className="truncate text-micro text-ink">{v.product.title}</p>
            </div>
          </button>
        ))}
      </div>

      {videos.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <p className="text-headline">No videos yet</p>
          <p className="mt-1 text-body text-ink-3">Check back soon.</p>
        </div>
      )}
    </main>
  );
}
