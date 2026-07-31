"use client";

import { useState, use } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Share2, Heart, ExternalLink, Globe } from "lucide-react";
import { brandById, videosByBrand } from "@/features/feed";
import { formatCount } from "@/utils/format";
import { useShare } from "@/hooks/useShare";
import { useToast } from "@/components/ui/Toast";
import { Avatar } from "@/components/ui/Avatar";
import { VerifiedBadge } from "@/components/ui/Badge";
import { cn } from "@/utils/cn";

export default function BrandProfilePage(props: { params: Promise<{ id: string }> }) {
  const params = use(props.params);
  const { id } = params;
  const brand = brandById(id);
  const router = useRouter();
  const share = useShare();
  const { toast } = useToast();
  const [following, setFollowing] = useState(false);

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

  const videos = videosByBrand(brand.id);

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

      <div className="relative h-36 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={brand.bannerUrl} alt="" className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-bg to-transparent" />
        <div className="absolute -bottom-8 left-4">
          <Avatar src={brand.logoUrl} alt={brand.name} size={64} className="border-2 border-bg" />
        </div>
      </div>

      <div className="px-4 pt-10">
        <div className="flex items-center gap-1.5">
          <h1 className="text-title font-bold tracking-tight">{brand.name}</h1>
          {brand.verified && <VerifiedBadge size={15} />}
        </div>
        <p className="mt-2 text-body text-ink-2">{brand.description}</p>

        <div className="mt-4 flex gap-6">
          <div>
            <div className="text-headline font-bold tabular-nums">{brand.followers}</div>
            <div className="text-caption text-ink-3">Followers</div>
          </div>
          <div>
            <div className="text-headline font-bold tabular-nums">{videos.length}</div>
            <div className="text-caption text-ink-3">Videos</div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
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
              window.open(brand.website, "_blank", "noopener,noreferrer");
              toast(`Opening ${brand.name}`);
            }}
            aria-label={`Visit ${brand.name} website`}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-ink-2 hover:bg-white/8 hover:text-ink"
          >
            <Globe size={18} strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {brand.categories.map((c) => (
            <span key={c} className="rounded-rsm border border-line bg-surface px-2.5 py-1 text-micro capitalize text-ink-2">
              {c}
            </span>
          ))}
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
